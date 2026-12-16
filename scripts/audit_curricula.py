"""Inventory supplied curriculum PDFs without changing source documents.

This is a planning audit, not a validated course-table importer. Course-code
matches are candidates only; they are not published course records.
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
import hashlib
import json
import logging
from pathlib import Path
import re
import shutil
import subprocess
import threading
from zoneinfo import ZoneInfo

from pypdf import PdfReader


_audit_context = threading.local()


class PDFWarningCollector(logging.Handler):
    def emit(self, record: logging.LogRecord) -> None:
        messages = getattr(_audit_context, "messages", None)
        if messages is not None:
            messages.append(record.getMessage())


def audit_file(path: Path, text_dir: Path, pdftotext: str) -> dict:
    record = {"file": path.name, "path": str(path.resolve()), "bytes": path.stat().st_size}
    _audit_context.messages = []
    try:
        record["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
        reader = PdfReader(path)
        record["pages"] = len(reader.pages)
        record["encrypted"] = bool(reader.is_encrypted)
        result = subprocess.run(
            [pdftotext, "-layout", "-enc", "UTF-8", str(path), "-"],
            capture_output=True,
            check=True,
            timeout=45,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        text = result.stdout.decode("utf-8")
        output = text_dir / (path.stem + ".txt")
        output.write_text(text, encoding="utf-8")
        pages = text.split("\f")
        if pages and not pages[-1].strip():
            pages.pop()
        compact = re.sub(r"\s+", "", text)
        major = re.search(r"专业代码[:：]([0-9]{5,8}[A-Z]?)", compact)
        raw_major_code = major.group(1) if major else None
        valid_major_code = raw_major_code if raw_major_code and re.fullmatch(r"\d{6}[A-Z]?", raw_major_code) else None
        codes = re.findall(r"(?m)^\s*(\d{8})(?=\s)", text)
        credit_matches = re.findall(r"毕业学分[:：]([0-9]+(?:\.[0-9]+)?)学分", compact)
        names = [line.strip() for line in text.splitlines() if line.strip()]
        urls = set(re.findall(r"https?://[^\s<>]+", text))
        for page in reader.pages:
            for ref in page.get("/Annots", []):
                annotation = ref.get_object()
                action = annotation.get("/A")
                if action:
                    action = action.get_object()
                    if action.get("/URI"):
                        urls.add(str(action["/URI"]))
        versions = re.findall(r"(20\d{2})版", path.stem)
        variants = [tag for tag in ("第二学士学位", "拔尖计划", "吴仲华班", "卓越", "师范") if tag in path.stem]
        record.update(
            title=names[0] if names else None,
            version_from_filename=versions[0] if versions else None,
            applicable_cohort_status="not_confirmed_by_this_audit",
            major_code=valid_major_code,
            major_code_raw=raw_major_code,
            variant_tags=variants,
            text_characters=len(compact),
            text_pages=len(pages),
            low_text_pages=[index + 1 for index, page in enumerate(pages) if len(re.sub(r"\s+", "", page)) < 80],
            course_code_row_candidates=len(codes),
            distinct_course_code_candidates=len(set(codes)),
            contains_curriculum_table_heading="课程设置及学时分配表" in compact,
            stated_graduation_credit_values=credit_matches,
            embedded_urls=sorted(urls),
            text_extract_path=str(output.resolve()),
            source_status="user_supplied_pdf_official_publication_url_not_verified",
            audit_status="text_extracted_not_course_data_validated",
        )
    except Exception as exc:
        record["error"] = f"{type(exc).__name__}: {exc}"
    record["pdf_structure_warning_count"] = len(_audit_context.messages)
    record["pdf_structure_warning_examples"] = _audit_context.messages[:3]
    return record


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--text-dir", type=Path, required=True)
    parser.add_argument("--pdftotext", default=shutil.which("pdftotext"))
    args = parser.parse_args()
    if not args.pdftotext:
        raise SystemExit("pdftotext is required")
    paths = sorted(args.source.rglob("*.pdf"))
    args.output.mkdir(parents=True, exist_ok=True)
    args.text_dir.mkdir(parents=True, exist_ok=True)
    pdf_logger = logging.getLogger("pypdf")
    pdf_logger.handlers = [PDFWarningCollector()]
    pdf_logger.propagate = False
    pdf_logger.setLevel(logging.WARNING)
    with ThreadPoolExecutor(max_workers=4) as pool:
        records = list(pool.map(lambda path: audit_file(path, args.text_dir, args.pdftotext), paths))
    good = [record for record in records if not record.get("error")]
    hashes = defaultdict(list)
    majors = defaultdict(list)
    for record in good:
        hashes[record["sha256"]].append(record["file"])
        if record["major_code"]:
            majors[record["major_code"]].append(record["file"])
    summary = {
        "audited_at": datetime.now(ZoneInfo("Asia/Shanghai")).isoformat(timespec="seconds"),
        "source_directory": str(args.source.resolve()),
        "pdf_count": len(paths),
        "successful_text_extractions": len(good),
        "total_pages": sum(record["pages"] for record in good),
        "total_bytes": sum(record["bytes"] for record in records),
        "filename_versions": dict(Counter(record["version_from_filename"] for record in good)),
        "page_count_distribution": dict(sorted(Counter(record["pages"] for record in good).items())),
        "unique_major_codes": len(majors),
        "files_missing_major_code": [record["file"] for record in good if not record["major_code"]],
        "invalid_major_code_values": {record["file"]: record["major_code_raw"] for record in good if record["major_code_raw"] and not record["major_code"]},
        "files_with_low_text_pages": [record["file"] for record in good if record["low_text_pages"]],
        "files_with_course_table_heading": sum(record["contains_curriculum_table_heading"] for record in good),
        "course_code_row_candidates": sum(record["course_code_row_candidates"] for record in good),
        "files_with_embedded_urls": sum(bool(record["embedded_urls"]) for record in good),
        "files_with_pdf_structure_warnings": sum(bool(record["pdf_structure_warning_count"]) for record in good),
        "pdf_structure_warning_count": sum(record["pdf_structure_warning_count"] for record in good),
        "variant_counts": dict(Counter(tag for record in good for tag in record["variant_tags"])),
        "duplicate_hash_groups": [names for names in hashes.values() if len(names) > 1],
        "multiple_plans_per_major_code": {key: value for key, value in majors.items() if len(value) > 1},
        "errors": [record for record in records if record.get("error")],
        "limits": [
            "Filename version does not confirm applicable student cohorts.",
            "Unique major codes are not a verified university-wide coverage denominator.",
            "Course-code candidates are not validated course rows or graduation-credit totals.",
            "No official publication URLs are inferred from local filenames.",
        ],
    }
    (args.output / "curricula-audit.json").write_text(
        json.dumps({"summary": summary, "files": records}, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    lines = [
        "# 培养方案数据盘点", "", f"盘点时间：{summary['audited_at']}",
        f"原始目录：`{summary['source_directory']}`", "",
        "## 实际文件情况", "",
        f"- PDF：{summary['pdf_count']} 份；合计 {summary['total_pages']} 页。",
        f"- 文字提取成功：{summary['successful_text_extractions']} 份；失败：{len(summary['errors'])} 份。",
        f"- 文件名版本：{json.dumps(summary['filename_versions'], ensure_ascii=False)}。",
        f"- 提取到 {summary['unique_major_codes']} 个不同专业代码；不等于已核定的全校专业数或覆盖率。",
        f"- 带标准课程表标题：{summary['files_with_course_table_heading']} 份。",
        f"- 8位课程代码行候选：{summary['course_code_row_candidates']} 条；仅用于评估规模，尚非已验证课程库。",
        f"- 含低文字量页的文件：{len(summary['files_with_low_text_pages'])} 份。",
        f"- 带可提取网址文本或URI注释的文件：{summary['files_with_embedded_urls']} 份。",
        f"- 文件哈希完全相同的重复组：{len(summary['duplicate_hash_groups'])} 组。", "",
        f"- PDF解析器报告结构容错警告的文件：{summary['files_with_pdf_structure_warnings']} 份，合计 {summary['pdf_structure_warning_count']} 条；明细保存在JSON，文字提取是否成功独立统计。",
        f"- 非标准专业代码原文值：{json.dumps(summary['invalid_major_code_values'], ensure_ascii=False)}；保留原值，待正式目录核对，不自动补零。", "",
        "## 特殊类型与多方案", "",
        f"文件名类型标签：{json.dumps(summary['variant_counts'], ensure_ascii=False)}。",
        "普通、师范、拔尖、卓越及第二学士学位计划需要分别标识；同专业代码不能直接合并。", "",
    ]
    for code, names in summary["multiple_plans_per_major_code"].items():
        lines.append(f"- {code}：" + "；".join(names))
    lines.extend([
        "", "## 抽样观察与处理决策", "",
        "- 计算机样本已完成课程表渲染检查：合并的类别/必选修/选修学分要求必须从表格几何关系恢复，不能只逐行拆分文本。",
        "- 课程代码保留字符串和前导零；课程名存在换行；实践学时存在‘周’单位。",
        "- 临床医学样本PDF第2页（印刷页499）的分配表存在分项数值与总计不易对齐的情况，已对渲染原页核查；列为原文汇总口径待复核，不据此强行凑数。",
        "- 文件名2024版不能自动推断适用于2024、2025、2026级；需取得封面说明或正式适用文件。",
        "- 本轮不执行完整课程识别与学分认定，结果仅为文件盘点与导入准备；完整导入需恢复合并单元格、选修组并逐类校验。", "",
        "## 逐文件清单", "",
        "| 文件 | 页数 | 专业代码 | 课程代码行候选 | 低文字量页 |", "| --- | ---: | --- | ---: | --- |",
    ])
    for record in records:
        lines.append(
            f"| {record['file']} | {record.get('pages', '失败')} | {record.get('major_code') or '待核对'} | "
            f"{record.get('course_code_row_candidates', '—')} | {','.join(map(str, record.get('low_text_pages', []))) or '无'} |"
        )
    (args.output / "培养方案数据盘点.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    compact_summary = {key: value for key, value in summary.items() if key not in {"multiple_plans_per_major_code", "limits"}}
    print(json.dumps(compact_summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
