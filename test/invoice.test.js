'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const coupons = require('../lib/coupons');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');
const reports = require('../lib/reports');

test('invoice matches billed HSN GST, apportioned discount, line tax and total', function () {
  const items = [
    { id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 640, qty: 1 },
    { id: 2, name: 'Tea', sku: 'TEA-1', hsn: '0902', price: 140, qty: 1 }
  ];
  const billed = pricing.computeTotals(items, 'WELCOME');
  const invoiceFigures = invoice.computeInvoiceFigures({
    items: items,
    coupon: 'WELCOME',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  });

  assert.deepEqual({
    subtotal: invoiceFigures.subtotal,
    discount: invoiceFigures.discount,
    tax: invoiceFigures.tax,
    cgst: invoiceFigures.cgst,
    sgst: invoiceFigures.sgst,
    total: invoiceFigures.total,
    lines: invoiceFigures.rows.map(function (row) {
      return { gstPercent: row.gstPercent, lineTax: row.lineTax };
    })
  }, {
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    cgst: billed.cgst,
    sgst: billed.sgst,
    total: billed.total,
    lines: billed.lines.map(function (line) {
      return { gstPercent: line.gstPercent, lineTax: line.tax };
    })
  });
});

test('invoice uses the configured HSN slab and matches billed tax and total', function () {
  const items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 2 }];
  const billed = pricing.computeTotals(items, '');
  const invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.equal(billed.tax, 10);
  assert.equal(billed.total, 210);
  assert.equal(invoiceFigures.rows[0].gstPercent, 5);
  assert.equal(invoiceFigures.tax, 10);
  assert.equal(invoiceFigures.total, 210);
});

test('invoice applies the billed SAVE10 cap and matches billed tax and total', function () {
  const items = [{ id: 2, name: 'Tea', sku: 'TEA-1', hsn: '0902', price: 2000, qty: 1 }];
  const billed = pricing.computeTotals(items, 'SAVE10');
  const invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  assert.equal(billed.discount, 150);
  assert.equal(billed.tax, 333);
  assert.equal(billed.total, 2183);
  assert.equal(invoiceFigures.tax, 333);
  assert.equal(invoiceFigures.discount, 150);
  assert.equal(invoiceFigures.total, 2183);
});

test('reconciliation matches equal billed GST and total figures', function () {
  const items = [{ id: 3, name: 'Tea', sku: 'TEA-2', hsn: '0902', price: 600, qty: 1 }];
  const billed = pricing.computeTotals(items, 'SAVE10');
  const order = {
    id: 1001,
    date: '01/01/2022',
    customer: 'In-memory customer',
    coupon: 'SAVE10',
    items: items,
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  };
  const reconciliation = reports.getGstReconciliation({ orders: [order] });

  assert.equal(billed.total, 637.2);
  assert.equal(invoice.computeInvoiceFigures(order).total, 637.2);
  assert.equal(reconciliation.rows[0].delta, 0);
  assert.equal(reconciliation.rows[0].matched, true);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(reconciliation.totalDelta, 0);
});

test('invoice does not apply SAVE10 below its configured minimum subtotal', function () {
  const order = {
    items: [{ id: 4, name: 'Tea', sku: 'TEA-3', hsn: '0902', price: 100, qty: 1 }],
    coupon: 'SAVE10'
  };

  assert.equal(coupons.validate('SAVE10', 100).valid, false);
  assert.equal(invoice.computeInvoiceFigures(order).discount, 0);
  assert.equal(invoice.computeInvoiceFigures(order).total, 118);
});
