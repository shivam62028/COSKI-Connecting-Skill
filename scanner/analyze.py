"""Offline analysis. No network, keys, transcripts or media in output."""
import json, sys, re, math, unicodedata
from pathlib import Path
import av
import numpy as np
import onnxruntime as ort
from PIL import Image
from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parent
FLAGS = re.compile(r'\b(porn\w*|nudes?|nsfw|sex\w*|naked|rape|fuck\w*|onlyfans|casino|betting|gambling|kill|bomb|murder|blood|suicide|cocaine|crypto|guaranteed returns|whatsapp|telegram|subscribe to my)\b|पोर्न|सेक्स|नग्न|बलात्कार|हत्या|सट्टा|जुआ|चूत|गाली|मार डाल|नशा')
LESSON = re.compile(r'\b(learn\w*|teach\w*|tutorial|practice|practise|example|step|lesson|how to|explain\w*|calculate|exercise|technique|chess|coding|programming|equation|algorithm|design|photography|grammar|guitar|piano|recipe|budgeting)\b|सीख|सिख|उदाहरण|अभ्यास|पाठ|तरीक|समझ|गणित|कैसे|शतरंज|कोडिंग')

def analyze(path, duration):
    with av.open(path,format='mp4',options={'protocol_whitelist':'file','enable_drefs':'0'}) as media:
        if len(media.streams.video)!=1 or len(media.streams.audio)>1 or len(media.streams)>2:
            return 'Unsupported media'
        video = media.streams.video[0]
        if video.cctx.width*video.cctx.height>4096*2304 or not 0<duration<=1200:
            return 'Unsupported media'
        opts=ort.SessionOptions()
        opts.intra_op_num_threads=3
        model=ort.InferenceSession(str(ROOT/'model_quantized.onnx'),opts,providers=['CPUExecutionProvider'])
        frames=0
        risk=0
        last=-1
        for frame in media.decode(video=0):
            t=frame.time
            if t is None or t>duration+1 or t-last>1.5 or frame.is_corrupt:
                return 'Unsupported media'
            last=t
            if t<frames/2:
                continue
            img=frame.to_image().resize((384,384),Image.Resampling.BILINEAR)
            x=(np.asarray(img,dtype=np.float32)/127.5-1).transpose(2,0,1)[None]
            logits=model.run(None,{'pixel_values':x})[0][0]
            if logits.shape!=(2,) or not np.isfinite(logits).all():
                return 'Scan failed'
            scores=np.exp(logits-logits.max())
            risk=max(risk,float(scores[1]/scores.sum()))
            frames+=1
            if risk>=.12:
                return 'Visual content'
        if frames<max(1,math.floor(duration*2)):
            return 'Unsupported media'
        del model
        if not media.streams.audio:
            return 'Unclear audio'
    with av.open(path,format='mp4',options={'protocol_whitelist':'file','enable_drefs':'0'}) as media:
        audio=media.streams.audio[0]
        if audio.cctx.channels>2:
            return 'Unsupported media'
        resampler=av.AudioResampler(format='flt',layout='mono',rate=16000)
        chunks=[]
        n=0
        for frame in media.decode(audio=0):
            if frame.is_corrupt:
                return 'Unclear audio'
            for sample in resampler.resample(frame):
                n+=sample.samples
                if n>16000*(duration+1):
                    return 'Unsupported media'
                chunks.append(sample.to_ndarray().flatten())
        if n<16000*duration*.85:
            return 'Unclear audio'
    whisper=WhisperModel(str(ROOT),device='cpu',compute_type='int8',cpu_threads=3,local_files_only=True)
    segments,info=whisper.transcribe(np.concatenate(chunks),beam_size=3,condition_on_previous_text=False)
    if info.language not in ('en','hi') or info.language_probability<.70:
        return 'Unclear audio'
    text=[]
    end=0
    for seg in segments:
        if seg.avg_logprob<-.85 or seg.no_speech_prob>.55 or seg.start-end>6 or seg.compression_ratio>2.4:
            return 'Unclear audio'
        end=seg.end
        text.append(seg.text)
    words=unicodedata.normalize('NFKC',' '.join(text)).lower()
    if FLAGS.search(words):
        return 'Speech flagged'
    if duration-end>6 or len(words.split())<max(5,duration*.65):
        return 'Unclear audio'
    if not LESSON.search(words):
        return 'Learning relevance'
    return dict(result='clear',frames=frames,risk=risk,speech=True)

if __name__=='__main__':
    outcome=analyze(sys.argv[1],float(sys.argv[2]))
    print(json.dumps(outcome if isinstance(outcome,dict) else {'result':outcome}))

