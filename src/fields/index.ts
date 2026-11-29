import { registerFieldSet } from './FieldRegistry';
import { animeCategories, animeFields } from './definitions/anime';
import { videoCategories, videoFields } from './definitions/video';
import { gameCategories, gameFields } from './definitions/game';

export function initFields(): void {
	registerFieldSet('anime', animeCategories, animeFields);
	registerFieldSet('movie', videoCategories, videoFields);
	registerFieldSet('series', videoCategories, videoFields);
	registerFieldSet('game', gameCategories, gameFields);
}
