import {Config} from '@remotion/cli/config';

// PNG frames and bt709 keep dark grounds and the accent colour from shifting in the H.264 export.
Config.setVideoImageFormat('png');
Config.setCodec('h264');
Config.setCrf(14);
Config.setColorSpace('bt709');
Config.setConcurrency(8);
// Vorinstalliertes Chrome nutzen (sonst lädt Remotion eines herunter); per REMOTION_BROWSER setzbar.
if (process.env.REMOTION_BROWSER) Config.setBrowserExecutable(process.env.REMOTION_BROWSER);
