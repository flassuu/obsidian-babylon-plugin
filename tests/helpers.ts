import { TFile } from 'obsidian';

// Obsidian's TFile has no public constructor in its typings, while the test
// stub does. Build one through the stub without upsetting the type checker.
export function makeTFile(path: string): TFile {
	const Ctor = TFile as unknown as new (p: string) => TFile;
	return new Ctor(path);
}
