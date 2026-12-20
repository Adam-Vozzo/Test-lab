"""Measure what each instrument actually sounds like from recorded master output.

Usage: python3 tools/sound-census/analyze.py <dir of .f32 recordings> [--target -23]

Reports, per instrument: integrated loudness (ITU-R BS.1770 K-weighting with
400 ms gated blocks), sample peak, share of energy above 2 kHz and below
120 Hz, note-onset rate, and each instrument's nearest timbral neighbours
(distance between level-normalised log-mel spectra). Also writes a .wav beside
every recording for listening, and census.json with all figures.
"""
import json,os,sys,wave
import numpy as np
def k_weight(n,SR):
    f=np.fft.rfftfreq(n,1/SR);z=np.exp(-2j*np.pi*f/SR)
    def H(b,a):return (b[0]+b[1]*z+b[2]*z*z)/(a[0]+a[1]*z+a[2]*z*z)
    w=2*np.pi*1500/SR;A=10**(4/40);al=np.sin(w)/(2*.7071);c=np.cos(w);r=2*np.sqrt(A)*al
    shelf=H([A*((A+1)+(A-1)*c+r),-2*A*((A-1)+(A+1)*c),A*((A+1)+(A-1)*c-r)],[(A+1)-(A-1)*c+r,2*((A-1)-(A+1)*c),(A+1)-(A-1)*c-r])
    w=2*np.pi*38/SR;al=np.sin(w)/(2*.5);c=np.cos(w)
    return shelf*H([(1+c)/2,-(1+c),(1+c)/2],[1+al,-2*c,1-al])
def lufs(x,SR):
    y=np.fft.irfft(np.fft.rfft(x)*k_weight(len(x),SR),len(x));n=int(.4*SR);h=n//4
    p=np.array([np.mean(y[i:i+n]**2) for i in range(0,len(y)-n,h)]);l=-.691+10*np.log10(p+1e-12)
    p=p[l>-70]
    if not len(p):return -120.
    p=p[10*np.log10(p)-.691>-.691+10*np.log10(p.mean())-10]
    return float(-.691+10*np.log10(p.mean()))
def mel(n,SR,bands=40):
    f=np.fft.rfftfreq(n,1/SR);m=lambda v:2595*np.log10(1+v/700);hz=700*(10**(np.linspace(m(40),m(16000),bands+2)/2595)-1)
    return np.array([np.clip(np.minimum((f-hz[i])/(hz[i+1]-hz[i]),(hz[i+2]-f)/(hz[i+2]-hz[i+1])),0,None) for i in range(bands)])
def main():
    d=sys.argv[1];target=float(sys.argv[sys.argv.index('--target')+1]) if '--target' in sys.argv else -23.
    ids=[f[:-4] for f in sorted(os.listdir(d)) if f.endswith('.f32')];n=2048;out={};feat={}
    if not ids:raise SystemExit('No .f32 recordings found')
    for i in ids:
        sr_path=f'{d}/{i}.sr'
        if os.path.isfile(sr_path):
            with open(sr_path) as rate:SR=int(rate.read())
        else:SR=44100  # legacy recordings
        if SR<=0:raise ValueError(f'{i} has no usable sample rate')
        B=mel(n,SR);f=np.fft.rfftfreq(n,1/SR)
        x=np.frombuffer(open(f'{d}/{i}.f32','rb').read(),dtype='<f4').astype(float)
        if len(x)<n or not np.isfinite(x).all():raise ValueError(f'{i} has invalid or empty audio')
        with wave.open(f'{d}/{i}.wav','wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(x,-1,1)*32767).astype('<i2').tobytes())
        P=np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x,n)[::512]*np.hanning(n),axis=1))**2
        tot=P.sum(1);loud=tot>tot.max()*1e-3 if tot.max()>0 else tot>1;M=np.log(P@B.T+1e-9);avg=P[loud].mean(0) if loud.any() else P.mean(0)+1e-12
        flux=np.maximum(np.diff(np.log(P@B.T+1e-6),axis=0),0).sum(1)
        onsets=np.sum((flux[1:-1]>flux[:-2])&(flux[1:-1]>flux[2:])&(flux[1:-1]>np.median(flux)*3+2))/(len(x)/SR)
        active=M[loud] if loud.any() else M
        mu=active.mean(0);feat[i]=np.concatenate([mu-mu.mean(),active.std(0)])
        L=lufs(x,SR);pk=20*np.log10(np.abs(x).max()+1e-9)
        out[i]=dict(lufs=round(L,1),peak_db=round(pk,1),above_2k_db=round(10*np.log10(avg[f>2000].sum()/avg.sum()+1e-12),1),below_120_pct=round(100*avg[f<120].sum()/avg.sum(),1),onsets_per_s=round(float(onsets),1),offset_from_target=round(L-target,1))
        out[i]['sample_rate']=SR
    X=np.array([feat[i] for i in ids]);D=np.sqrt(((X[:,None]-X[None])**2).mean(2));med=float(np.median(D[np.triu_indices(len(ids),1)])) if len(ids)>1 else 0.
    print(f"{'instrument':14}{'LUFS':>7}{'peak':>7}{'>2k dB':>8}{'<120%':>7}{'ons/s':>7}{'vs tgt':>8}  nearest timbre (median distance {med:.2f})")
    for a,i in enumerate(ids):
        o=out[i];near=[(ids[j],round(float(D[a,j]),2)) for j in np.argsort(D[a])[1:3]];o['nearest']=near
        print(f"{i:14}{o['lufs']:7.1f}{o['peak_db']:7.1f}{o['above_2k_db']:8.1f}{o['below_120_pct']:7.1f}{o['onsets_per_s']:7.1f}{o['offset_from_target']:+8.1f}  "+', '.join(f'{k} {v}' for k,v in near))
    L=[o['lufs'] for k,o in out.items() if k!='signal']
    if L:print(f"collection loudness spread: {max(L)-min(L):.1f} LU (target {target} LUFS)")
    json.dump(dict(target=target,median_timbre_distance=med,instruments=out),open(f'{d}/census.json','w'),indent=1)
if __name__=='__main__':main()
