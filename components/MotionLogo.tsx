import Image from "next/image";
import type { CSSProperties } from "react";
import { MOTION_LOGO } from "@/lib/brand";
import styles from "./MotionLogo.module.css";

const { bounds } = MOTION_LOGO;
const artworkStyle: CSSProperties = {
  position: "absolute",
  width: `${MOTION_LOGO.width / bounds.width * 100}%`,
  height: "auto",
  maxWidth: "none",
  left: `${-bounds.x / bounds.width * 100}%`,
  top: `${-bounds.y / bounds.height * 100}%`,
};

export default function MotionLogo({ className = "", width, priority = false }: {
  className?: string;
  width?: number;
  priority?: boolean;
}) {
  return <span className={`motion-logo ${styles.frame} ${className}`} style={{
    "--motion-logo-width": width ? `${width}px` : "100%",
    aspectRatio: `${bounds.width} / ${bounds.height}`,
  } as CSSProperties}>
    <Image src={MOTION_LOGO.src} alt="MOTION" width={MOTION_LOGO.width} height={MOTION_LOGO.height}
      style={artworkStyle} priority={priority} unoptimized />
  </span>;
}
