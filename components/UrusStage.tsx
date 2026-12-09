import Image from "next/image";

/** The original Las Vegas photograph, held completely still. */
export default function UrusStage() {
  return (
    <div className="me-urus-stage">
      <div className="me-hero-image">
        <div className="me-hero-photo">
          <Image
            src="/campaign/urus-vegas.webp"
            alt="The custom blue and black MOTION Lamborghini Urus in Las Vegas"
            fill
            sizes="100vw"
            priority
            draggable={false}
          />
        </div>
      </div>
      <div className="me-hero-shade" aria-hidden="true" />
    </div>
  );
}
