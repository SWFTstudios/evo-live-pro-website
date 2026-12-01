"""Pull real content out of the current pages so the v3 mockups use Evo's own copy and prices."""
import re, json, html
P = 'public/'
def tpl(name):
    s = open(P + name).read()
    return s[s.index('id="dc-tpl"'):]
strip = lambda x: html.unescape(re.sub(r'<[^>]+>', '', x)).strip()
data = {}
ev = tpl('events.html')
pk = []
for m in re.finditer(r'<article class="rv e-card".*?</article>', ev, re.S):
    a = m.group(0)
    pk.append({'name': strip(re.search(r'<h3[^>]*>(.*?)</h3>', a, re.S).group(1)),
               'price': strip(re.search(r'<span class="e-disp"[^>]*>(\$[^<]*)</span>', a).group(1)),
               'items': [strip(x) for x in re.findall(r'<li[^>]*><span aria-hidden="true"[^>]*>✦</span><span>(.*?)</span></li>', a)],
               'crew': strip(re.search(r'<strong[^>]*>Crew:</strong>(.*?)</p>', a, re.S).group(1))})
top = re.search(r'Top tier.*?</article>', ev, re.S).group(0)
pk.append({'name': 'The Bespoke Production Reserve', 'price': '$22,500+',
           'items': [strip(x) for x in re.findall(r'<li[^>]*><span aria-hidden="true"[^>]*>✦</span><span>(.*?)</span></li>', top)],
           'crew': strip(re.search(r'<strong[^>]*>Crew:</strong>(.*?)</p>', top, re.S).group(1))})
data['packages'] = pk
al = []
for m in re.finditer(r'<div class="rv e-snap (b-\w+)[^"]*".*?(?=<div class="rv e-snap|</div></div>\s*</section>)', ev, re.S):
    a = m.group(0)
    t = re.search(r'<h3[^>]*>(.*?)</h3>', a, re.S)
    rows = re.findall(r'<li[^>]*><span[^>]*>(.*?)</span><span[^>]*>(.*?)</span></li>', a)
    al.append({'key': m.group(1), 'title': strip(t.group(1)) if t else '', 'rows': [[strip(x), strip(y)] for x, y in rows]})
data['alacarte'] = al
regions = []
for m in re.finditer(r'<details.*?</details>', ev, re.S):
    a = m.group(0)
    regions.append({'region': strip(re.search(r'<summary.*?<span class="e-disp"[^>]*>(.*?)</span>', a, re.S).group(1)),
                    'venues': [[strip(x), strip(y)] for x, y in re.findall(r'<li[^>]*><span[^>]*>(.*?)</span><span[^>]*>(.*?)</span></li>', a)]})
data['venues'] = regions
data['brands'] = [strip(x) for x in re.findall(r'<li class="rv"[^>]*><span class="e-disp"[^>]*>(.*?)</span></li>', ev)]
ph = open(P + 'photos.html').read()
lst = re.search(r'photos\(\) \{ return (\[.*?\]); \}', ph, re.S).group(1)
data['photos'] = json.loads(lst)
ab = tpl('about.html')
crew = []
for m in re.finditer(r'<ul[^>]*>((?:<li[^>]*><span[^>]*>[^<]*</span><span[^>]*>[^<]*</span></li>)+)</ul>', ab):
    crew.append([[strip(x), strip(y)] for x, y in re.findall(r'<li[^>]*><span[^>]*>(.*?)</span><span[^>]*>(.*?)</span></li>', m.group(1))])
data['crew_qa'] = crew[:2]
data['capabilities'] = [[strip(t), strip(d)] for t, d in re.findall(r'class="rv e-card"[^>]*><span class="e-disp"[^>]*>(.*?)</span><span aria-hidden="true"[^>]*>→</span><span[^>]*>(.*?)</span></a>', ab)]
rn = tpl('rentals.html')
a = rn[rn.index('id="packages"'):]
data['rental_packages_raw'] = strip(a[:6000])[:1500]
json.dump(data, open('mockups/v3/content.json', 'w'), indent=1, ensure_ascii=False)
print({k: (len(v) if isinstance(v, list) else 'str') for k, v in data.items()})
