import type {ImgHTMLAttributes} from 'react';
import AppImage from './appImage';

export default function AnimalImage({image, ...props}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'sizes' | 'alt'> & {image: string; alt: string}) {
  const small = image.replace('.webp', '-128.webp');
  const responsive = !image.startsWith('premium');
  return <AppImage {...props} src={'/' + image} loading="eager" decoding="async"
    srcSet={responsive ? `/${small} 128w, /${image} 256w` : undefined}
    sizes={responsive ? '(min-width:1024px) 9vw, calc((100vw - 48px) / 6)' : undefined}/>;
}
