import sys
def ed(p,*rs):
    s=open(p,encoding='utf-8').read()
    for a,b in rs:
        assert s.count(a)>=1,(p,s.count(a),a); s=s.replace(a,b)
    open(p,'w',encoding='utf-8').write(s)
