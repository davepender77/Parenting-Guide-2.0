import handprintImg from "@assets/image_1771981782907.png";

interface HandprintIconProps {
  size?: number;
  className?: string;
}

export function HandprintIcon({ size = 24, className }: HandprintIconProps) {
  const containerSize = size;
  const imgScale = 3.5;

  return (
    <div
      className={className}
      style={{
        width: containerSize,
        height: containerSize,
        overflow: "hidden",
        position: "relative",
        flexShrink: 0,
        borderRadius: "50%",
      }}
    >
      <img
        src={handprintImg}
        alt="Handprint"
        draggable={false}
        style={{
          position: "absolute",
          width: containerSize * imgScale,
          height: "auto",
          top: `-${containerSize * 0.15}px`,
          left: `-${containerSize * 0.2}px`,
          filter: "brightness(0) invert(1)",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}

export function HandprintHero({ className }: { className?: string }) {
  return (
    <div className={className} style={{ position: "relative" }}>
      <img
        src={handprintImg}
        alt="Child handprints"
        draggable={false}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          filter: "hue-rotate(165deg) saturate(0.65) brightness(0.9) drop-shadow(0 4px 12px rgba(0,0,0,0.08))",
        }}
      />
    </div>
  );
}
