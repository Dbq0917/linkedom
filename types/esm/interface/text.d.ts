/**
 * @implements globalThis.Text
 */
export class Text extends CharacterData implements globalThis.Text {
    constructor(ownerDocument: any, data?: string);
    get wholeText(): string;
    cloneNode(): Text;
    toString(): any;
}
import { CharacterData } from './character-data.js';
