import Image from "next/image";

export function TemplateImage({ src, alt }: { src: string; alt: string }) {
  if (!src) return null;
  const cloudinarySource = getCloudinaryImageSource(src);
  return (
    <picture>
      {cloudinarySource ? <source srcSet={cloudinarySource.srcSet} sizes="(max-width: 768px) 100vw, 960px" /> : null}
      <Image
        src={cloudinarySource?.src ?? src}
        alt={alt}
        width={960}
        height={640}
        unoptimized
        className="mx-auto max-h-[28rem] w-full max-w-3xl rounded-2xl object-cover"
      />
    </picture>
  );
}

function getCloudinaryImageSource(src: string): { src: string; srcSet: string } | null {
  const match = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/.exec(src);
  if (!match) return null;
  const [, prefix, assetPath] = match;
  const sources = [480, 960, 1440].map((width) => `${prefix}f_auto,q_auto,w_${width},c_limit/${assetPath} ${width}w`);
  return {
    src: `${prefix}f_auto,q_auto,w_960,c_limit/${assetPath}`,
    srcSet: sources.join(", "),
  };
}

export function TemplateAudio({ src }: { src: string }) {
  if (!src) return null;
  return <audio className="mx-auto w-full max-w-sm" controls preload="none" src={src} />;
}
