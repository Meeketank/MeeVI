export interface Recorder { stop(): Promise<Blob>; stream: MediaStream }

export async function startRecording(kind: 'mic' | 'camera' | 'screen'): Promise<Recorder> {
  let stream: MediaStream;
  if (kind === 'mic') stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  else if (kind === 'camera') stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: true });
  else {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  }
  const type = ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
  const mime = kind === 'mic' ? ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) : type;
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined), chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.start(250);
  return { stream, stop: () => new Promise((res) => { rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); res(new Blob(chunks, { type: rec.mimeType })); }; rec.stop(); }) };
}
