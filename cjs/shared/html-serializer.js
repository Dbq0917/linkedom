'use strict';
const {serialize, serializeOuter} = require('parse5');

const {getTreeAdapter} = require('./parse5-adapter.js');

const options = node => ({
  treeAdapter: getTreeAdapter(node.ownerDocument || node)
});

const CDATA = /\uE000([\s\S]*?)\uE001/g;

const restore = html => html.includes('\uE000') ?
  html.replace(CDATA, '<![CDATA[$1]]>') :
  html;

const serializeHTML = node => restore(serialize(node, options(node)));
exports.serializeHTML = serializeHTML;

const serializeHTMLOuter = node => restore(serializeOuter(node, options(node)));
exports.serializeHTMLOuter = serializeHTMLOuter;
