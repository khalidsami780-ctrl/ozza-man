import math
W,H=590,1280
def proj(cam, tgt, fov, P):
    f=[tgt[i]-cam[i] for i in range(3)]; n=math.sqrt(sum(x*x for x in f)); f=[x/n for x in f]
    up=[0,1,0]
    r=[f[1]*up[2]-f[2]*up[1], f[2]*up[0]-f[0]*up[2], f[0]*up[1]-f[1]*up[0]]
    rn=math.sqrt(sum(x*x for x in r)); r=[x/rn for x in r]
    u=[r[1]*f[2]-r[2]*f[1], r[2]*f[0]-r[0]*f[2], r[0]*f[1]-r[1]*f[0]]
    d=[P[i]-cam[i] for i in range(3)]
    z=sum(d[i]*f[i] for i in range(3))
    if z<=0.1: return None
    x=sum(d[i]*r[i] for i in range(3)); y=sum(d[i]*u[i] for i in range(3))
    t=math.tan(math.radians(fov/2))
    return (x/z)/(t*W/H), (y/z)/t, z
def ring_px(fov,d,radius=1.1):
    return 2*math.degrees(math.atan(radius/d))/fov*H
def scan(name,cam,tgt,fov,hy=3.6):
    print(f"--- {name}")
    for d in (20,40,60,80,100,140,180):
        p=proj(cam,tgt,fov,[0,hy,-d])
        if p is None: print(f"  d={d}: behind"); continue
        nx,ny,z=p
        print(f"  d={d:3d}: ndc=({nx:+.2f},{ny:+.2f}) in_frame={'Y' if abs(nx)<=1 and abs(ny)<=1 else 'N'} ring_px={ring_px(fov,d):5.1f}")
scan("C+D fov56 y5.6 z9.2",[0,5.6,9.2],[0,4.45,-16],56)
scan("E4  fov58 y5.3 z9.0 x0.6",[0.6,5.3,9.0],[-0.62,4.45,-16],58)
