import crowdSmall from "../../assets/landing/crowd-900.webp";
import crowd from "../../assets/landing/crowd.webp";
import recordingSmall from "../../assets/landing/recording-600.webp";
import recording from "../../assets/landing/recording.webp";

/** Generated photos with the background cut out, so the live light shows behind them. */
/** `feet` is how far down the photo the floor is. */
export const RECORDING = { src: recording, small: recordingSmall, width: 1100, height: 690, feet: 0.976 };
export const CROWD = { src: crowd, small: crowdSmall, width: 1536, height: 604 };

export async function load(photo: { src: string; small: string }): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = innerWidth < 760 ? photo.small : photo.src;
  await image.decode();
  return image;
}
