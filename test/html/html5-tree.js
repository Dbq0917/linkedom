const assert = require('../assert.js').for('HTML5 Tree Construction');

const {parseHTML} = global[Symbol.for('linkedom')];

const samples = [
  [
    '<table><tr><td>a</td></tr></table>',
    '<table><tbody><tr><td>a</td></tr></tbody></table>'
  ],
  [
    '<b><i>1</b>2</i>',
    '<b><i>1</i></b><i>2</i>'
  ],
  [
    '<p>a<div>b</div>c',
    '<p>a</p><div>b</div>c'
  ],
  [
    '<svg><circle /></svg>',
    '<svg><circle></circle></svg>'
  ],
  [
    '<textarea><b>&amp;</textarea>',
    '<textarea>&lt;b&gt;&amp;</textarea>'
  ]
];

for (const [input, output] of samples) {
  const {document} = parseHTML(input);
  assert(document.toString(), output, input);
}

const {document} = parseHTML(
  '<div CLASS="test"><input type="checkbox" checked></div>'
);

assert(document.querySelector('div').className, 'test', 'class name');
assert(document.querySelector('div').getAttribute('CLASS'), 'test', 'CLASS');
assert(document.querySelector('input').checked, true, 'checked');
