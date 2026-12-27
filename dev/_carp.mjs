// çarpışma ölçüsü: kapsüllerle (geçici)
import { Vector3 } from 'three';
const V=()=>new Vector3(),u=V(),w=V(),d=V(),a1=V(),b1=V();
export function segseg(p,q,r,s){u.subVectors(q,p);w.subVectors(s,r);d.subVectors(p,r);const a=u.dot(u),e=w.dot(w),f=w.dot(d),c=u.dot(d),b=u.dot(w),D=a*e-b*b;let x=D>1e-9?Math.min(1,Math.max(0,(b*f-c*e)/D)):0,y=e>1e-9?(b*x+f)/e:0;if(y<0){y=0;x=a>1e-9?Math.min(1,Math.max(0,-c/a)):0;}else if(y>1){y=1;x=a>1e-9?Math.min(1,Math.max(0,(b-c)/a)):0;}a1.copy(p).addScaledVector(u,x);b1.copy(r).addScaledVector(w,y);return a1.distanceTo(b1);}
export function segdisc(p,q,c,n,R){let m=9;for(let i=0;i<=12;i++){a1.lerpVectors(p,q,i/12).sub(c);const h=a1.dot(n),l=Math.sqrt(Math.max(0,a1.lengthSq()-h*h));m=Math.min(m,Math.hypot(h,Math.max(0,l-R)));}return m;}
export function clear(K,b,g={}){const P=b.points,s=b.spec,n=P.barDir.clone(),nr=new Vector3(1,0,0).applyQuaternion(P.quat),up=new Vector3(0,1,0).applyQuaternion(P.quat),pad=g.pad||0,
 crown=K.H.clone().addScaledVector(K.F.clone().sub(K.H).normalize(),.12),leg=x=>[crown.clone().addScaledVector(n,x),K.F.clone().addScaledVector(n,x)],stT=K.seat.clone().addScaledVector(up,-.06),
 tubes={at:[K.H,K.bb,.036],ust:[K.H,K.bb.clone().lerp(stT,.8),.024],sele:[K.bb,stT,.026],otur:[K.seat.clone().addScaledVector(new Vector3(0,0,1).applyQuaternion(P.quat),.11),K.seat.clone().addScaledVector(new Vector3(0,0,1).applyQuaternion(P.quat),-.12),.05],bacak1:[...leg(.07),.028],bacak2:[...leg(-.07),.028],gidon:[K.GL.clone().lerp(K.G,.16),K.G.clone().lerp(K.GL,.16),.026],zincir:[K.bb,K.R,.045]};
 const mid=K.HP,neck=K.S0.clone().add(K.S1).multiplyScalar(.5),ch=neck.clone().sub(K.HP),fwd=K.S0.clone().sub(K.S1).cross(ch).normalize().negate();/*öne*/ if(fwd.dot(new Vector3(0,0,1).applyQuaternion(g.qc||P.quat))<0)fwd.negate();
 const c0=K.HP.clone().addScaledVector(ch,.35),c1=neck.clone().addScaledVector(ch,-.12);const side=K.S0.clone().sub(K.S1).normalize();
 const limbs={govdeL:[c0.clone().addScaledVector(side,.05),c1.clone().addScaledVector(side,.08),.115+pad],govdeR:[c0.clone().addScaledVector(side,-.05),c1.clone().addScaledVector(side,-.08),.115+pad],legen:[K.HP,K.HP,.12],bas:[K.C,K.C,.155],ust0:[K.S0,K.E0,.05],on0:[K.E0,K.W0,.042],ust1:[K.S1,K.E1,.05],on1:[K.E1,K.W1,.042],but0:[K.H0,K.K0,.072],but1:[K.H1,K.K1,.072],bal0:[K.K0,K.A0,.068],bal1:[K.K1,K.A1,.066]};
 const o={};let e=0;const add=(k,c)=>{if(c<.0)e+=c*c;if(c<.012)o[k]=+(c*1000).toFixed(0);};
 for(const l in limbs){const[p,q,r]=limbs[l];const foot=l==='bal0'||l==='bal1';
  add(l+'-onteker',segdisc(p,q,K.F,n,s.R)-r-.032);add(l+'-arkateker',segdisc(p,q,K.R,nr,s.Rr)-r-.032);
  for(const t in tubes){if((l==='on0'||l==='on1')&&t==='gidon')continue;if(l==='legen'&&t==='otur')continue;const[x,y,rr]=tubes[t];let r2=r;if(foot&&(t==='zincir'))r2=.045;add(l+'-'+t,segseg(p,q,x,y)-r2-rr);}}
 const self=[['on0','govdeL',.015],['on0','govdeR',.015],['ust1','bas',0],['ust0','bas',0],['on0','but0',.02],['on0','but1',.02],['ust0','but0',.02],['on0','bal0',0],['on1','but1',0],['ust1','but1',0],['but0','but1',.03],['bal0','bal1',0],['but0','bal1',.0],['but1','bal0',0],['but0','govdeL',.05],['but1','govdeR',.05],['but1','govdeL',.05],['but0','govdeR',.05]];
 for(const[i,j,t] of self){const A=limbs[i],B=limbs[j];let q0=A[0],q1=A[1];if(i.startsWith('but')&&j.startsWith('gov'))q0=A[0].clone().lerp(A[1],.45);if(i==='but0'&&j==='but1'){add(i+j,segseg(A[0].clone().lerp(A[1],.3),A[1],B[0].clone().lerp(B[1],.3),B[1])-A[2]-B[2]+t);continue;}add(i+'-'+j,segseg(q0,q1,B[0],B[1])-A[2]-B[2]+t);}
 return[e,o];}
const M=[['HP','S0',18],['HP','S1',18],['C','C',6],['H0','K0',9.5],['H1','K1',9.5],['K0','A0',4],['K1','A1',4],['S0','E0',2],['S1','E1',2],['E0','W0',2],['E1','W1',2]];
export function com(K){const c=V();let m=0;for(const[a,b,w]of M){c.addScaledVector(K[a],w*.5).addScaledVector(K[b],w*.5);m+=w;}for(const[n,w]of[['F',3.5],['R',4],['bb',5],['H',3.5]]){c.addScaledVector(K[n],w);m+=w;}return c.multiplyScalar(1/m);}
