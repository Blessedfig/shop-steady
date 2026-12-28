// Code 128 (set B) barcode as an SVG, for member cards and reward codes. A store's USB or Bluetooth scanner types the
// code into whatever field has focus, such as Shopify POS > Discount, so staff can scan instead of typing.
(function () {
  const P =
    '11011001100 11001101100 11001100110 10010011000 10010001100 10001001100 10011001000 10011000100 10001100100 11001001000 11001000100 11000100100 10110011100 10011011100 10011001110 10111001100 10011101100 10011100110 11001110010 11001011100 11001001110 11011100100 11001110100 11101101110 11101001100 11100101100 11100100110 11101100100 11100110100 11100110010 11011011000 11011000110 11000110110 10100011000 10001011000 10001000110 10110001000 10001101000 10001100010 11010001000 11000101000 11000100010 10110111000 10110001110 10001101110 10111011000 10111000110 10001110110 11101110110 11010001110 11000101110 11011101000 11011100010 11011101110 11101011000 11101000110 11100010110 11101101000 11101100010 11100011010 11101111010 11001000010 11110001010 10100110000 10100001100 10010110000 10010000110 10000101100 10000100110 10110010000 10110000100 10011010000 10011000010 10000110100 10000110010 11000010010 11001010000 11110111010 11000010100 10001111010 10100111100 10010111100 10010011110 10111100100 10011110100 10011110010 11110100100 11110010100 11110010010 11011011110 11011110110 11110110110 10101111000 10100011110 10001011110 10111101000 10111100010 11110101000 11110100010 10111011110 10111101110 11101011110 11110101110 11010000100 11010010000 11010011100'.split(
      ' ',
    ); // patterns 0..105 (1 = bar, 0 = space, 11 modules each)
  const STOP = '1100011101011';
  function bits(text) {
    const vals = [...String(text)].map(ch => {
      const c = ch.charCodeAt(0) - 32;
      if (c < 0 || c > 94) throw new Error('Code 128 B: unsupported character');
      return c;
    });
    let sum = 104;
    vals.forEach((v, i) => {
      sum += v * (i + 1);
    });
    return [104, ...vals, sum % 103].map(v => P[v]).join('') + STOP;
  }
  // returns an <svg> element; quiet zone of 10 modules on each side
  function svg(text, { height = 70, module = 2 } = {}) {
    const b = '0000000000' + bits(text) + '0000000000',
      NS = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 ' + b.length + ' 40');
    s.setAttribute('preserveAspectRatio', 'none');
    s.setAttribute('width', b.length * module);
    s.setAttribute('height', height);
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', 'Barcode for ' + text);
    s.setAttribute('shape-rendering', 'crispEdges');
    const bg = document.createElementNS(NS, 'rect');
    bg.setAttribute('width', b.length);
    bg.setAttribute('height', 40);
    bg.setAttribute('fill', '#fff');
    s.append(bg);
    let d = '';
    for (let i = 0; i < b.length;) {
      if (b[i] === '1') {
        let j = i;
        while (b[j] === '1') j++;
        d += 'M' + i + ' 0h' + (j - i) + 'v40h-' + (j - i) + 'z';
        i = j;
      } else i++;
    }
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    p.setAttribute('fill', '#000');
    s.append(p);
    return s;
  }
  window.Code128 = { bits, svg };
})();
