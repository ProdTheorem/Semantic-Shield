import type { PictureName } from '../../content/extras';
import type { Picture } from './draw';
import { blink } from './blink';
import { flash } from './flash';
import { heart } from './heart';
import { light } from './light';
import { wing } from './wing';

/** Every drawing, by the name a content file uses. */
export const PICTURES: Record<PictureName, Picture> = { ...heart, ...blink, ...wing, ...flash, ...light };
