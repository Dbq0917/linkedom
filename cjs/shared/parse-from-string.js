'use strict';
const HTMLParser2 = require('htmlparser2');
const {parse: parseHTML, parseFragment} = require('parse5');

const {ELEMENT_NODE} = require('./constants.js');
const {CUSTOM_ELEMENTS, END, PREV, VALUE} = require('./symbols.js');
const {keys} = require('./object.js');

const {getTreeAdapter} = require('./parse5-adapter.js');
const {knownBoundaries, knownSiblings} = require('./utils.js');
const {attributeChangedCallback, connectedCallback} = require('../interface/custom-element-registry.js');

const {Parser} = HTMLParser2;

const HTML_ROOT = /<html[\s/>]/i;
const HEAD_OR_BODY = /<(?:head|body)[\s/>]/i;
const DOCTYPE = /^\s*<!doctype\s+([^>]+)>/i;

let notParsing = true;

const append = (self, node, active) => {
  const end = self[END];
  node.parentNode = self;
  knownBoundaries(end[PREV], node, end);
  if (active && node.nodeType === ELEMENT_NODE)
    connectedCallback(node);
  return node;
};

const attribute = (element, end, attribute, value, active) => {
  attribute[VALUE] = value;
  attribute.ownerElement = element;
  knownSiblings(end[PREV], attribute, end);
  if (attribute.name === 'class')
    element.className = value;
  if (active)
    attributeChangedCallback(element, attribute.name, null, value);
};

const flattenHTML = document => {
  const {documentElement} = document;
  if (!documentElement || documentElement.localName !== 'html')
    return;
  const containers = [];
  let next = documentElement[END][PREV];
  while (next && next !== documentElement) {
    if (
      next.nodeType === ELEMENT_NODE &&
      (next.localName === 'head' || next.localName === 'body')
    )
      containers.unshift(next);
    next = next[PREV];
  }
  if (!containers.length)
    return;
  const nodes = [];
  for (const container of containers) {
    for (const child of container.childNodes)
      nodes.push(child);
  }
  for (const container of containers)
    container.remove();
  for (const node of nodes)
    documentElement.appendChild(node);
};

const extractDoctype = (document, markup) => {
  const match = DOCTYPE.exec(markup);
  if (match) {
    document.doctype = match[1].trim();
    return markup.slice(match[0].length);
  }
  return markup;
};

const moveChildren = (parent, fragment) => {
  let child = fragment.firstChild;
  while (child) {
    const next = child.nextSibling;
    parent.appendChild(child);
    child = next;
  }
};

const parseHTMLIntoDocument = (document, markupLanguage) => {
  const adapter = getTreeAdapter(document);
  if (HTML_ROOT.test(markupLanguage)) {
    parseHTML(markupLanguage, {treeAdapter: adapter});
    if (!HEAD_OR_BODY.test(markupLanguage))
      flattenHTML(document);
  }
  else {
    const markup = extractDoctype(document, markupLanguage);
    const fragment = parseFragment(
      document.createElement('body'),
      markup,
      {treeAdapter: adapter}
    );
    moveChildren(document, fragment);
  }
  return document;
};

const parseXMLIntoDocument = (document, markupLanguage) => {
  const {active} = document[CUSTOM_ELEMENTS];

  let node = document;
  let parsingCData = false;

  const content = new Parser({
    // <!DOCTYPE ...>
    onprocessinginstruction(name, data) {
      if (name.toLowerCase() === '!doctype')
        document.doctype = data.slice(name.length).trim();
    },

    // <tagName>
    onopentag(name, attributes) {
      node = append(node, document.createElement(name), false);

      let end = node[END];
      for (const name of keys(attributes))
        attribute(node, end, document.createAttribute(name), attributes[name], active);
    },

    // #text, #comment
    oncomment(data) { append(node, document.createComment(data), active); },
    ontext(text) {
      if (parsingCData) {
        append(node, document.createCDATASection(text), active);
      } else {
        append(node, document.createTextNode(text), active);
      }
    },

    // #cdata
    oncdatastart() { parsingCData = true; },
    oncdataend() { parsingCData = false; },

    // </tagName>
    onclosetag() {
      node = node.parentNode;
    }
  }, {
    lowerCaseAttributeNames: false,
    decodeEntities: true,
    xmlMode: true
  });

  content.write(markupLanguage);
  content.end();

  return document;
};

const isNotParsing = () => notParsing;
exports.isNotParsing = isNotParsing;

const parseFromString = (document, isHTML, markupLanguage) => {
  notParsing = false;
  try {
    return isHTML ?
      parseHTMLIntoDocument(document, markupLanguage) :
      parseXMLIntoDocument(document, markupLanguage);
  }
  finally {
    notParsing = true;
  }
};
exports.parseFromString = parseFromString;

const parseFragmentFromString = (context, markupLanguage) => {
  const ownerDocument = context.ownerDocument || context;
  const adapter = getTreeAdapter(ownerDocument);
  const {host} = context;
  const fragmentContext = context.nodeType === ELEMENT_NODE ?
    context :
    (host && host.localName !== 'html' ? host : ownerDocument.createElement('body'));
  notParsing = false;
  try {
    return parseFragment(
      fragmentContext,
      markupLanguage,
      {treeAdapter: adapter}
    );
  }
  finally {
    notParsing = true;
  }
};
exports.parseFragmentFromString = parseFragmentFromString;
