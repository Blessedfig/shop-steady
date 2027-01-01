// What a lived store of another kind has in it (Jan 2027: the app played as a coffee shop, a home-cleaning company and a
// game shop). seed.js 'lived:cafe' | 'lived:cleaning' | 'lived:games' takes the bookstore's year (books-seed.js) and
// dresses it as that kind: its name, its stock, its bills and its sales. All made up.
const item = (sku, t, cat, have, min, sold30, cost, price, vendor, lead) => ({isbn:'', sku, t, a:'', cat, cond:'new', have, min, sold30, cost, price, vendor, lead, src:'stock'});
module.exports = {
  cafe: {name:'Lakeside Coffee', stockCat:'Food and ingredients', notes:{'Wholesale book order':'Beans and milk', 'Publisher order':'Pastry and paper goods'}, salesX:1,
    inv:[item('BEAN-HOUSE-5', 'House blend beans, 5 lb', 'Coffee', 4, 6, 18, 42, 0, 'Local roaster', 3),
      item('BEAN-12OZ', 'House blend, 12 oz bag', 'Retail coffee', 9, 6, 11, 8.5, 16, 'Local roaster', 3),
      item('CUP-12', '12 oz hot cups (sleeve of 50)', 'Paper goods', 3, 8, 24, 5.1, 0, 'Foodservice distributor', 5),
      item('MILK-GAL', 'Whole milk, gallon', 'Dairy', 7, 10, 90, 3.9, 0, 'Dairy', 1),
      item('MUG-LAKE', 'Lakeside mug', 'Gifts', 2, 4, 5, 6, 15, 'Local potter', 14)]},
  // no counter and no drawer: money comes in by check, card link or transfer, and the work isn't sales-taxed here
  cleaning: {name:'Northside Home Cleaning', stockCat:'Supplies', notes:{'Wholesale book order':'Cleaning supplies', 'Publisher order':'Cloths, mop heads and gas'}, stockX:0.15, noTax:true, salesX:1, inv:[]},
  games: {name:'Corner Table Games', stockCat:'Inventory purchases', notes:{'Wholesale book order':'Distributor order', 'Publisher order':'Trading card order'}, salesX:1,
    inv:[item('TCG-BOOST-01', 'Trading card booster pack', 'Trading cards', 64, 36, 140, 3.1, 4.99, 'Hobby distributor A', 4),
      item('TCG-BOX-01', 'Trading card booster box', 'Trading cards', 2, 3, 4, 92, 129.99, 'Hobby distributor A', 4),
      item('BG-HARBOR', 'Harbor Town (board game)', 'Board games', 1, 2, 3, 22.5, 44.99, 'Hobby distributor B', 5),
      item('PAINT-BLK', 'Miniature paint, black', 'Paints', 5, 6, 9, 2.4, 4.5, 'Hobby distributor B', 5),
      item('DICE-7', 'Dice set, 7 pieces', 'Accessories', 11, 8, 15, 3.5, 9.99, 'Hobby distributor A', 4)]},
  // dress(kind, money): the bookstore's made-up year as this kind's
  dress(kind, m){
    const k = module.exports[kind], r2 = n => Math.round(n * 100) / 100;
    m.exp.forEach(e => { if (k.notes[e.note]){ if (k.stockX) e.amt = r2(e.amt * k.stockX); e.cat = k.stockCat; e.note = k.notes[e.note]; } });
    if (k.noTax) Object.values(m.days).forEach(d => { const t = d.tax || 0; d.total = r2(d.total - t); d.card = r2(d.total); d.cash = 0; d.tax = 0; });
    return m;
  }
};
