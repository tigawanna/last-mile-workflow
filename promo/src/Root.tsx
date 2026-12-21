import { Composition } from "remotion";
import { Promo, totalSceneSeconds, transitionCount, transitionFrames } from "./Promo";

const fps = 30;

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="Promo"
      component={Promo}
      durationInFrames={totalSceneSeconds * fps - transitionCount * transitionFrames}
      fps={fps}
      width={1920}
      height={1080}
    />
  );
};
