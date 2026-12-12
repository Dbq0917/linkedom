'use strict';
const {
  ATTRIBUTE_NODE,
  CDATA_SECTION_NODE,
  COMMENT_NODE,
  DOCUMENT_FRAGMENT_NODE,
  DOCUMENT_TYPE_NODE,
  ELEMENT_NODE,
  SVG_NAMESPACE,
  TEXT_NODE
} = require('./constants.js');

const {
  CONTENT,
  CUSTOM_ELEMENTS,
  DOCTYPE,
  END,
  MODE,
  NEXT,
  PREV,
  PRIVATE,
  VALUE
} = require('./symbols.js');

const {attributeChangedCallback} = require('../interface/custom-element-registry.js');
const {getEnd, knownAdjacent, knownSiblings} = require('./utils.js');
const {nextSibling, previousSibling} = require('./node.js');

const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';
const NO_QUIRKS = 'no-quirks';

const adapters = new WeakMap;

const qualifiedName = ({name, prefix}) => prefix ? `${prefix}:${name}` : name;

const attributesOf = element => {
  const attributes = [];
  let next = element[NEXT];
  while (next && next.nodeType === ATTRIBUTE_NODE) {
    attributes.push(next);
    next = next[NEXT];
  }
  return attributes;
};

const findAttribute = (element, name) => {
  let next = element[NEXT];
  while (next && next.nodeType === ATTRIBUTE_NODE) {
    if (next.name === name)
      return next;
    next = next[NEXT];
  }
  return null;
};

const attrValue = (attrs, name) => {
  for (const attr of attrs) {
    if (attr.name === name)
      return attr.value;
  }
  return '';
};

const createAdapter = document => {
  const addAttribute = (element, {name, value, prefix, namespace}) => {
    const qualified = qualifiedName({name, prefix});
    const existing = findAttribute(element, qualified);
    if (existing) {
      existing[VALUE] = String(value);
      if (qualified === 'class')
        element.className = value;
      return;
    }
    const attribute = document.createAttribute(qualified);
    attribute[VALUE] = String(value);
    attribute.ownerElement = element;
    if (prefix) {
      attribute.localAttributeName = name;
      attribute.prefix = prefix;
      attribute.namespace = namespace;
    }
    let next = element[NEXT];
    while (next.nodeType === ATTRIBUTE_NODE)
      next = next[NEXT];
    knownSiblings(next[PREV], attribute, next);
    if (qualified === 'class')
      element.className = value;
    if (document[CUSTOM_ELEMENTS].active)
      attributeChangedCallback(element, qualified, null, attribute[VALUE]);
  };

  const adoptAttributes = (element, attrs) => {
    const known = new Set(attributesOf(element).map(({name}) => name));
    for (const attr of attrs) {
      const qualified = qualifiedName(attr);
      if (!known.has(qualified)) {
        known.add(qualified);
        addAttribute(element, attr);
      }
    }
  };

  const adoptSVG = (parent, node) => {
    if (node.nodeType !== ELEMENT_NODE || node.namespaceURI !== SVG_NAMESPACE)
      return;
    if (parent.nodeType === ELEMENT_NODE && parent.namespaceURI === SVG_NAMESPACE)
      node.ownerSVGElement = parent.ownerSVGElement ||
        (parent.localName === 'svg' ? parent : null);
    else
      node.ownerSVGElement = null;
  };

  return {
    createDocument() {
      return document;
    },

    createDocumentFragment() {
      return document.createDocumentFragment();
    },

    createElement(tagName, namespaceURI, attrs) {
      let element;
      if (namespaceURI === SVG_NAMESPACE) {
        element = document.createElementNS(SVG_NAMESPACE, tagName);
        element.ownerSVGElement = null;
      }
      else if (namespaceURI === HTML_NAMESPACE) {
        const {active, registry} = document[CUSTOM_ELEMENTS];
        const is = attrValue(attrs, 'is');
        const name = is || (tagName.includes('-') ? tagName : '');
        if (active && name && registry.has(name)) {
          const {Class} = registry.get(name);
          element = new Class;
        }
        else
          element = document.createElement(tagName, is ? {is} : undefined);
      }
      else {
        element = document.createElement(tagName);
        Object.defineProperty(element, 'namespaceURI', {value: namespaceURI});
      }
      for (const attr of attrs)
        addAttribute(element, attr);
      return element;
    },

    createCommentNode(data) {
      return document.createComment(data);
    },

    createTextNode(value) {
      return document.createTextNode(value);
    },

    appendChild(parentNode, newNode) {
      parentNode.insertBefore(newNode, parentNode[END]);
      adoptSVG(parentNode, newNode);
    },

    insertBefore(parentNode, newNode, referenceNode) {
      parentNode.insertBefore(newNode, referenceNode || parentNode[END]);
      adoptSVG(parentNode, newNode);
    },

    setTemplateContent(templateElement, contentElement) {
      templateElement[CONTENT] = contentElement;
      contentElement[PRIVATE] = templateElement;
    },

    getTemplateContent(templateElement) {
      return templateElement;
    },

    setDocumentType(document, name, publicId, systemId) {
      let doctype = document[DOCTYPE];
      if (!doctype) {
        const {firstChild} = document;
        if (firstChild && firstChild.nodeType === DOCUMENT_TYPE_NODE)
          doctype = firstChild;
      }
      if (!doctype) {
        doctype = document.createDocumentType(name, publicId, systemId);
        document[DOCTYPE] = doctype;
        document.insertBefore(doctype, document.firstChild);
      }
      else {
        doctype.name = name;
        doctype.publicId = publicId;
        doctype.systemId = systemId;
      }
    },

    setDocumentMode(document, mode) {
      document[MODE] = mode;
    },

    getDocumentMode(document) {
      return document[MODE] || NO_QUIRKS;
    },

    detachNode(node) {
      if (!node.parentNode)
        return;
      if (typeof node.remove === 'function')
        node.remove();
      else {
        const next = getEnd(node)[NEXT];
        knownAdjacent(node[PREV], next);
        node[PREV] = null;
        getEnd(node)[NEXT] = null;
        node.parentNode = null;
      }
    },

    insertText(parentNode, text) {
      const {lastChild} = parentNode;
      if (lastChild && lastChild.nodeType === TEXT_NODE)
        lastChild[VALUE] += text;
      else
        parentNode.insertBefore(document.createTextNode(text), parentNode[END]);
    },

    insertTextBefore(parentNode, text, referenceNode) {
      const previous = previousSibling(referenceNode);
      if (previous && previous.nodeType === TEXT_NODE)
        previous[VALUE] += text;
      else
        parentNode.insertBefore(document.createTextNode(text), referenceNode);
    },

    adoptAttributes,

    getFirstChild(node) {
      return node.firstChild;
    },

    getChildNodes(node) {
      const nodes = [];
      let child = node.firstChild;
      while (child) {
        nodes.push(child);
        child = nextSibling(child);
      }
      return nodes;
    },

    getParentNode(node) {
      return node.parentNode;
    },

    getAttrList(element) {
      return attributesOf(element).map(attribute => {
        const value = attribute[VALUE];
        if (attribute.namespace) {
          return {
            name: attribute.localAttributeName || attribute.name,
            value,
            prefix: attribute.prefix,
            namespace: attribute.namespace
          };
        }
        return {name: attribute.name, value};
      });
    },

    getTagName(element) {
      return element.localName;
    },

    getNamespaceURI(element) {
      return element.namespaceURI;
    },

    getTextNodeContent(textNode) {
      const value = textNode[VALUE];
      return textNode.nodeType === CDATA_SECTION_NODE ?
        `\uE000${value}\uE001` :
        value;
    },

    getCommentNodeContent(commentNode) {
      return commentNode[VALUE];
    },

    getDocumentTypeNodeName(doctypeNode) {
      return doctypeNode.name;
    },

    getDocumentTypeNodePublicId(doctypeNode) {
      return doctypeNode.publicId;
    },

    getDocumentTypeNodeSystemId(doctypeNode) {
      return doctypeNode.systemId;
    },

    isTextNode(node) {
      return node.nodeType === TEXT_NODE || node.nodeType === CDATA_SECTION_NODE;
    },

    isCommentNode(node) {
      return node.nodeType === COMMENT_NODE;
    },

    isDocumentTypeNode(node) {
      return node.nodeType === DOCUMENT_TYPE_NODE;
    },

    isElementNode(node) {
      return node.nodeType === ELEMENT_NODE;
    },

    isDocumentFragmentNode(node) {
      return node.nodeType === DOCUMENT_FRAGMENT_NODE;
    },

    setNodeSourceCodeLocation() {},

    getNodeSourceCodeLocation() {
      return null;
    },

    updateNodeSourceCodeLocation() {}
  };
};

const getTreeAdapter = document => {
  let adapter = adapters.get(document);
  if (!adapter) {
    adapter = createAdapter(document);
    adapters.set(document, adapter);
  }
  return adapter;
};
exports.getTreeAdapter = getTreeAdapter;
