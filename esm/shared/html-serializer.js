import {serialize, serializeOuter} from 'parse5';

import {getTreeAdapter} from './parse5-adapter.js';

const options = node => ({
  treeAdapter: getTreeAdapter(node.ownerDocument || node)
});

const CDATA = /\uE000([\s\S]*?)\uE001/g;

const restore = html => html.includes('\uE000') ?
  html.replace(CDATA, '<![CDATA[$1]]>') :
  html;

export const serializeHTML = node => restore(serialize(node, options(node)));

export const serializeHTMLOuter = node => restore(serializeOuter(node, options(node)));
