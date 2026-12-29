"""The film's forces, times and loads, and the step-by-step wave calculation behind them. All inputs are invented."""
import json, numpy as np
g,M,T,R=1.3,0.019,310.,8.314462
ID,MD,P1,P2=0.3032,80.,60e5,15e5
A=np.pi*ID**2/4; c=np.sqrt(g*R*T/M); dP=MD*c/A
rho=lambda p:p*M/(R*T)
L={'U1':8.,'U2':12.,'U3':4.,'Vu':3.,'Vd':3.,'D1':4.,'D2':12.,'D3':8.}
print(f"A {A:.4f} m2  c {c:.1f} m/s  dP {dP/1e5:.2f} bar  F=mc {MD*c/1e3:.1f} kN  dP*A {dP*A/1e3:.1f} kN")
print(f"choke check p2/p1 {(P2+dP)/(P1-dP):.3f} < {(2/(g+1))**(g/(g-1)):.3f}")
print(f"near elbow {(P2+dP)*A/1e3:.1f} kN  far {P2*A/1e3:.1f} kN; u_dn {MD/(rho(P2+dP)*A):.0f} u_up {MD/(rho(P1-dP)*A):.0f} m/s; tonnes {MD*c/9.81/1e3:.2f}")
B=c/A; K=MD/(P1-B*MD); DT=1/4000; dx=c*DT           # K: choked valve passes MD on the first wave
def run(t_op,T_end):
    LU=L['U1']+L['U2']+L['U3']+L['Vu'];LD=L['Vd']+L['D1']+L['D2']+L['D3']
    nu,nd=round(LU/dx),round(LD/dx)
    pu,mu=np.full(nu+1,P1),np.zeros(nu+1);pd,md=np.full(nd+1,P2),np.zeros(nd+1);H=[]
    f=.012
    fr=lambda m,r:f*dx/(2*r*ID*A*A)*m*abs(m)
    for k in range(1,int(T_end/DT)+1):
        s=1. if t_op==0 else min(1,k*DT/t_op)
        cp=pu[:-1]+B*mu[:-1]-fr(mu[:-1],rho(P1));cm=pu[1:]-B*mu[1:]+fr(mu[1:],rho(P1))
        a,b=pu.copy(),mu.copy();a[1:-1]=(cp[:-1]+cm[1:])/2;b[1:-1]=(cp[:-1]-cm[1:])/2/B
        a[0]=P1;b[0]=(P1-cm[0])/B;a[-1]=cp[-1]/(1+B*K*s);b[-1]=K*s*a[-1];q=b[-1];pu,mu=a,b
        cp=pd[:-1]+B*md[:-1]-fr(md[:-1],rho(P2));cm=pd[1:]-B*md[1:]+fr(md[1:],rho(P2))
        a,b=pd.copy(),md.copy();a[1:-1]=(cp[:-1]+cm[1:])/2;b[1:-1]=(cp[:-1]-cm[1:])/2/B
        b[0]=q;a[0]=cm[0]+B*q;a[-1]=P2;b[-1]=(cp[-1]-P2)/B;pd,md=a,b
        H.append((mu,md))
    U=np.array([h[0] for h in H]);D=np.array([h[1] for h in H]);out={}
    # boundaries sampled at elbows: leg force = p-front balance = -d/dt int m dx
    def seg(h,x0,x1):
        x=np.arange(h.shape[1])*dx;C=np.concatenate([np.zeros((len(h),1)),np.cumsum((h[:,1:]+h[:,:-1])/2*dx,1)],1)
        i=lambda X:np.array([np.interp(X,x,r) for r in C]);return i(x1)-i(x0)
    e=np.cumsum([0,8,12,4,3]);
    for n,j in (('U1',0),('U2',1),('U3',2)):out[n]=seg(U,e[j],e[j+1])
    out['V']=seg(U,e[3],e[4])+seg(D,0,3)
    for n,a,b in (('D1',3,7),('D2',7,19),('D3',19,27)):out[n]=seg(D,a,b)
    return {n:-np.gradient(v,DT) for n,v in out.items()},U,D
F0,U,D=run(0,.07)
for n,v in F0.items(): i=np.where(abs(v)>1000)[0];print(n,f"peak {v[np.argmax(abs(v))]/1e3:6.1f} kN  active {i[0]*DT*1e3:.1f}-{i[-1]*DT*1e3:.1f} ms")
F1,_,_=run(1.,1.6)
for n,v in F1.items(): print('1 s',n,f"peak {v[np.argmax(abs(v))]/1e3:6.2f} kN")
print('hand: L*m/t D2 =',L['D2']*MD/1/1e3,'kN; news length at 1 s',c)
def sdof(F,fn,z=.02):
    w=2*np.pi*fn;x=v=0;o=[]
    for f in F: v+=(f/1-2*z*w*v-w*w*x)*DT;x+=v*DT;o.append(x*w*w)
    return np.array(o)
for fn in (5,10,17.5,25): 
    P=np.zeros(2400);P[:round(12/c/DT)]=1;print('DLF one kick L/c=28.6ms at',fn,'Hz',round(abs(sdof(P,fn)).max(),2))
# ---- the rest of the film's numbers
print(f"shut: P1*A {P1*A/1e3:.1f} kN  P2*A {P2*A/1e3:.1f} kN  left over on the bore {(P1-P2)*A/1e3:.1f} kN = {(P1-P2)*A/9.81/1e3:.1f} tonnes; sum {abs(-P1*A+(P1-P2)*A+P2*A)/1e3:.1f} kN; bellows anchor {P1*A/1e3:.0f} kN")
u=MD/(rho(P2+dP)*A)
print(f"kick lasts L/c {12/c*1e3:.1f} ms; valve's own straight 2*m*c {2*MD*c/1e3:.0f} kN; first bend at 3 m: news {3/c*1e3:.1f} ms, gas {3/u*1e3:.0f} ms and m*v {MD*u/1e3:.1f} kN")
P=np.zeros(2400);P[:round(12/c/DT)]=1
print(f"swing at 12 Hz: {abs(sdof(P,12.,.04)).max():.2f}x with 4 % damping, {2*np.sin(np.pi*12*12/c):.2f}x with none (2 sin(pi f t))")
json.dump(dict(c=c,A=A,dP=dP,F=MD*c,P1=P1,P2=P2,ud=MD/(rho(P2+dP)*A),uu=MD/(rho(P1-dP)*A),slow={n:float(abs(v).max()) for n,v in F1.items()}),open('truth.json','w'))
