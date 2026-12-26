import sys,re
for p in sys.argv[2:]:
    L=open(p,encoding='utf-8',errors='replace').read().split('\n'); n=int(sys.argv[1])
    for i,l in enumerate(L):
        m=re.match(r'^\s*not ok \d+ - (.*)',l)
        if not m: continue
        blk=[]
        for q in L[i+1:i+60]:
            if re.match(r'^\s*(not )?ok \d+',q) or q.strip()=='...': break
            blk.append(q.strip())
        s=' '.join(blk); e=re.search(r"error: (.*?)(?: code:| name:| expected:| actual:| operator:| stack:|$)",s); loc=re.search(r"location: '([^']*)'",s)
        print('##',m.group(1)[:90],'|',(loc.group(1).split('/')[-1] if loc else ''),'\n   ',(e.group(1) if e else s)[:n])
