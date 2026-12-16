"""Prepare college assignments and a small, explicitly requested popularity ranking."""
from pathlib import Path
from html.parser import HTMLParser
import json,openpyxl

class TransferResultsParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.heading=None; self.appendix=False; self.in_table=False
        self.tables=0; self.rows=[]; self.row=[]; self.cell=None
    def handle_starttag(self,tag,attrs):
        if tag=='h2':self.heading=[]
        elif tag=='table' and self.appendix:self.in_table=True;self.tables+=1
        elif tag=='tr' and self.in_table:self.row=[]
        elif tag=='td' and self.in_table:self.cell=[]
    def handle_data(self,data):
        if self.heading is not None:self.heading.append(data)
        if self.cell is not None:self.cell.append(data)
    def handle_endtag(self,tag):
        if tag=='h2' and self.heading is not None:
            self.appendix=''.join(self.heading).strip().startswith('附录 B：转入人数全排名')
            self.heading=None
        elif tag=='td' and self.cell is not None:
            self.row.append(''.join(self.cell).strip());self.cell=None
        elif tag=='tr' and self.in_table and self.row:self.rows.append(self.row)
        elif tag=='table' and self.in_table:self.in_table=False;self.appendix=False

def transfer_results_from_html(html):
    parser=TransferResultsParser();parser.feed(html)
    if parser.tables!=1:raise ValueError('需要唯一的2026年转入人数附录B表格')
    transfers={}
    for row in parser.rows:
        if len(row)!=3 or not row[2].isdigit() or row[1] in transfers:
            raise ValueError(f'附录B存在无效或重复记录：{row!r}')
        transfers[row[1]]=int(row[2])
    if len(transfers)!=75 or sum(transfers.values())!=1141:
        raise ValueError('2026年附录B应有75个专业、合计1141人')
    return transfers

root=Path(__file__).resolve().parents[1]
catalog=json.loads((root/'public/data/catalog.json').read_text(encoding='utf-8'))
transfers=transfer_results_from_html((root.parent/'转专业相关文件/转专业分析报告.html').read_text(encoding='utf-8-sig'))
w=openpyxl.load_workbook(root.parent/'转专业相关文件/2026江苏大学转专业数据.xlsx',read_only=True,data_only=True)
rows=[r for r in list(w['全部专业详情'].values)[1:] if isinstance(r[0],(int,float)) and r[2]]
def norm(s):return s.replace('（','(').replace('）',')').replace(' ','')
by_name={norm(r[2]):r for r in rows}
official_list='https://jwc.ujs.edu.cn/__local/8/DD/67/A427124F46D02A4046FDA98D998_A2E4603C_12C87.pdf'
extras={
 '冶金工程':('材料科学与工程学院','https://material.ujs.edu.cn/info/1724/30352.htm'),
 '化学':('化学化工学院',official_list), '化学(师范)':('化学化工学院',official_list),
 '工程管理':('智能科学与工程学院','https://znxy.ujs.edu.cn/info/1511/3711.htm'),
 '市场营销':('管理学院',official_list),'应用化学':('化学化工学院',official_list),
 '教育技术学(师范)':('师范学院（教育学院）','https://jsjy.ujs.edu.cn/'),
 '材料科学与工程':('材料科学与工程学院','https://material.ujs.edu.cn/zsgz/bkszs.htm'),
 '能源与动力工程(卓越)':('能源与动力工程学院',official_list),
 '能源与动力工程(吴仲华班)':('能源与动力工程学院',official_list),
 '药学':('药学院','https://phar.ujs.edu.cn/info/1072/1455.htm'),
 '药物制剂':('药学院','https://phar.ujs.edu.cn/info/1072/1455.htm'),
 '计算机科学与技术(拔尖计划)':('计算机科学与通信工程学院',official_list),
 '财务管理':('财经学院',official_list),
 '食品科学与工程':('食品科学与工程学院','https://spswxy.ujs.edu.cn/'),
 '食品营养与健康':('食品科学与工程学院','https://spswxy.ujs.edu.cn/'),
 '食品质量与安全':('食品科学与工程学院','https://spswxy.ujs.edu.cn/xygk/xssz/spzlyaqx.htm'),
 '高分子材料与工程':('材料科学与工程学院','https://material.ujs.edu.cn/zsgz/bkszs.htm')}
colleges={}
for p in catalog['plans']:
    name=norm(p['name'])
    if name in by_name:college,source=by_name[name][1],'用户提供的2026江苏大学转专业数据.xlsx · 全部专业详情'
    else:college,source=extras[name]
    colleges[p['id']]=dict(college=college,source=source)
popular=[]
for i,r in enumerate(sorted(rows,key=lambda r:-r[3])[:10]):
    matches=[p for p in catalog['plans'] if norm(p['name'])==norm(r[2]) and p['track']=='普通培养']
    if r[2] not in transfers:raise ValueError(f'附录B缺少热门专业：{r[2]}')
    popular.append(dict(rank=i+1,name=r[2],college=r[1],applicants=r[3],planId=matches[0]['id'] if len(matches)==1 else None,transfers=transfers[r[2]]))
data=dict(colleges=colleges,popular=popular,
    popularitySource=dict(year=2026,asOf='2026-07-01 00:00',metric='转专业报名人数',source='用户提供的2026江苏大学转专业数据.xlsx · 全部专业详情'),
    transferResultsSource=dict(year=2026,metric='公示名单转入人数',cohorts=[2023,2024,2025],
        source='用户提供的转专业分析报告.html · 附录 B',originalSource='教务处公示附件《2026年本科生转专业名单（挂网）》',verification='报告统计，未重新核对原始公示 PDF'))
(root/'src/major-meta.json').write_text(json.dumps(data,ensure_ascii=False),encoding='utf-8')
print(f'Prepared {len(colleges)} college assignments and {len(popular)} ranking entries. No source files copied to the website.')
