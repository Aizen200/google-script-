/**
 * Sample raw inventory rows.
 *
 * This is the same "raw" shape that src/data/sheetsAdapter.js produces from a
 * Google Sheet, so swapping the source needs no UI changes. Derived numbers
 * (ready / other / total stock, status) are computed in
 * src/data/normalize.js, never stored here.
 *
 * Warehouses : bhiwandi, otherStores, vasai, aquaWh, ecom
 */

const item = (
  sku,
  brand,
  name,
  category,
  {
    bulk = null,
    corp = null,
    gst = 18,
    wh = [0, 0, 0, 0, 0],
    comp = 0,
    tags = [],
    video = false,
    moq = 50,
    image = null,
  } = {},
) => ({
  id: sku,
  sku,
  brand,
  name,
  category,
  imageUrl: image,
  videoUrl: null, // demo data has no real video links; the badge comes from hasVideo
  hasVideo: video,
  description: DETAILS[sku]?.description ?? defaultDescription(name, category, moq),
  specs: DETAILS[sku]?.specs ?? [],
  bulkPrice: bulk,
  corporatePrice: corp,
  gstRate: gst,
  moq,
  warehouses: { bhiwandi: wh[0], otherStores: wh[1], vasai: wh[2], aquaWh: wh[3], ecom: wh[4] },
  components: comp,
  tags,
});

function defaultDescription(name, category, moq) {
  return `${name} from our ${category.toLowerCase()} range, available for bulk and corporate orders. Minimum order ${moq} pcs; custom branding available on request.`;
}

/** Demo descriptions + specifications for a few products (sheets supply their own). */
const DETAILS = {
  'XECH-PB10': {
    description:
      'Slim 10,000 mAh power bank with 20W PD fast charging over USB-C and a USB-A port for a second device. Aluminium shell that takes laser engraving well — a reliable corporate gift.\n\nShips in a retail box with a Type-C cable.',
    specs: [
      { label: 'Capacity', value: '10,000 mAh' },
      { label: 'Output', value: '20W PD (USB-C), 18W QC (USB-A)' },
      { label: 'Weight', value: '210 g' },
      { label: 'Branding', value: 'Laser engraving / UV print' },
      { label: 'Warranty', value: '1 year' },
    ],
  },
  'XECH-TWS': {
    description:
      'True wireless earbuds with environmental noise cancellation on calls, 30 hours total playback with the case, and Type-C charging.',
    specs: [
      { label: 'Bluetooth', value: '5.3' },
      { label: 'Playback', value: '6 h (30 h with case)' },
      { label: 'Charging', value: 'Type-C' },
      { label: 'Water resistance', value: 'IPX4' },
    ],
  },
  'EO-BTL750': {
    description:
      'Double-wall vacuum insulated steel bottle that keeps drinks hot for 12 hours and cold for 24. Leak-proof lid, powder-coated finish ideal for logo engraving.',
    specs: [
      { label: 'Capacity', value: '750 ml' },
      { label: 'Material', value: '304 stainless steel' },
      { label: 'Hot / cold', value: '12 h / 24 h' },
      { label: 'Branding', value: 'Laser engraving' },
    ],
  },
  'EO-KIT5': {
    description:
      'Five-piece onboarding kit: steel bottle, A5 notebook, pen, bamboo desk organiser and jute tote, packed in a branded gift box. Supplied semi-knocked-down (SKD) and assembled to order.',
    specs: [
      { label: 'Contents', value: 'Bottle, notebook, pen, organiser, tote' },
      { label: 'Packaging', value: 'Custom printed gift box' },
      { label: 'Lead time', value: '7–10 days for branded kits' },
    ],
  },
  'AQ-SMART': {
    description:
      'Smart bottle with an LED hydration reminder and app sync to track daily water intake. Rechargeable over USB-C; one charge lasts about two weeks.',
    specs: [
      { label: 'Capacity', value: '500 ml' },
      { label: 'Battery', value: '~14 days per charge' },
      { label: 'App', value: 'iOS & Android' },
    ],
  },
  'TM-WALL12': {
    description: 'Silent-sweep 12" wall clock with no ticking. The dial can be printed with your logo for offices and events.',
    specs: [
      { label: 'Size', value: '12 inch (30 cm)' },
      { label: 'Movement', value: 'Silent sweep quartz' },
      { label: 'Branding', value: 'Full-colour dial print' },
    ],
  },
  'RC-BKP156': {
    description:
      'Water-resistant laptop backpack with a padded 15.6" sleeve, hidden anti-theft pocket and luggage strap.',
    specs: [
      { label: 'Laptop size', value: 'Up to 15.6"' },
      { label: 'Capacity', value: '25 L' },
      { label: 'Material', value: 'Water-resistant polyester' },
    ],
  },
};

export const BRANDS = ['XECH', 'EO', 'Aquaminder', 'Timalfi', 'Rico'];

export const SAMPLE_INVENTORY = [
  // ── XECH ────────────────────────────────────────────────────────────
  item('XECH-PB10', 'XECH', 'XECH 10000mAh Slim Power Bank', 'Power Banks', {
    bulk: 649, corp: 749, wh: [38200, 4200, 12500, 0, 1800], comp: 2400, tags: ['Bestseller', 'Corporate Gifting', 'Fast Charging'], video: true,
  }),
  item('XECH-TWS', 'XECH', 'XECH AirBeat TWS Earbuds', 'Audio', {
    bulk: 899, corp: 1049, wh: [14800, 2100, 6200, 0, 950], comp: 1200, tags: ['ENC', 'Type-C'], video: true,
  }),
  item('XECH-CH20', 'XECH', 'XECH 20W PD Wall Charger', 'Chargers', {
    bulk: 279, corp: 329, wh: [9800, 1500, 2400, 0, 600], tags: ['BIS Certified'],
  }),
  item('XECH-SPK', 'XECH', 'XECH Boom Mini Bluetooth Speaker', 'Audio', {
    bulk: 1249, corp: 1449, wh: [3600, 800, 1100, 0, 240], comp: 650, tags: ['IPX5', 'Corporate Gifting'], video: true,
  }),
  item('XECH-CBL3', 'XECH', 'XECH 3-in-1 Braided Cable', 'Cables', {
    bulk: 149, corp: 179, wh: [42000, 6000, 18500, 0, 3200],
    tags: ['Bulk Ready', 'Low MOQ'], moq: 100,
  }),
  item('XECH-SW1', 'XECH', 'XECH Pulse Smartwatch', 'Wearables', {
    bulk: 1899, corp: 2199,
    tags: ['New Launch', 'AMOLED'], video: true,
  }),
  item('XECH-MSE', 'XECH', 'XECH Wireless Silent Mouse', 'Computer Accessories', {
    bulk: 349, wh: [1320, 210, 0, 0, 90], tags: ['Silent Click'],
  }),
  item('XECH-WCP', 'XECH', 'XECH 15W Wireless Charging Pad', 'Chargers', {
    wh: [380, 40, 0, 0, 0], tags: ['Qi Certified'],
  }),

  // ── EO ──────────────────────────────────────────────────────────────
  item('EO-BTL750', 'EO', 'EO Steel Thermo Bottle 750ml', 'Drinkware', {
    bulk: 429, corp: 499, wh: [11200, 1800, 4100, 0, 700], tags: ['Corporate Gifting', 'Laser Engraving'],
  }),
  item('EO-MUG', 'EO', 'EO Ceramic Travel Mug', 'Drinkware', {
    bulk: 239, corp: 279, wh: [5200, 900, 1300, 0, 0], tags: ['Custom Print'],
  }),
  item('EO-DSK', 'EO', 'EO Bamboo Desk Organiser', 'Office', {
    bulk: 549, corp: 649, wh: [2600, 300, 0, 0, 120], tags: ['Eco Friendly'],
  }),
  item('EO-JUTE', 'EO', 'EO Jute Tote Bag', 'Bags', {
    bulk: 189, corp: 219, gst: 5, wh: [24800, 3000, 0, 0, 1100],
    tags: ['Eco Friendly', 'Event Merch'], moq: 100,
  }),
  item('EO-NBA5', 'EO', 'EO Recycled A5 Notebook', 'Stationery', {
    bulk: 119, corp: 139, wh: [3400, 500, 0, 0, 0], tags: ['Recycled Paper'], moq: 100,
  }),
  item('EO-KIT5', 'EO', 'EO Welcome Kit (5-in-1)', 'Gift Sets', {
    bulk: 1599, corp: 1799, wh: [420, 0, 0, 0, 0], comp: 2600,
    tags: ['SKD', 'Customisable', 'Onboarding'], video: true, moq: 25,
  }),
  item('EO-PEN10', 'EO', 'EO Seed Paper Pen (Pack of 10)', 'Stationery', {
    corp: 99, wh: [64, 0, 0, 0, 0], tags: ['Plantable'],
  }),

  // ── Aquaminder ──────────────────────────────────────────────────────
  item('AQ-SMART', 'Aquaminder', 'Aquaminder Smart Hydration Bottle', 'Smart Bottles', {
    bulk: 1149, corp: 1299, wh: [0, 600, 0, 8400, 450], tags: ['LED Reminder', 'App Sync'], video: true,
  }),
  item('AQ-FLT600', 'Aquaminder', 'Aquaminder Filter Bottle 600ml', 'Bottles', {
    bulk: 699, corp: 799, wh: [0, 300, 0, 4350, 200], tags: ['BPA Free'],
  }),
  item('AQ-KIDS', 'Aquaminder', 'Aquaminder Kids Sipper 400ml', 'Bottles', {
    bulk: 329, corp: 379, wh: [0, 0, 0, 3150, 0], tags: ['Kids', 'Leak Proof'],
  }),
  item('AQ-CART3', 'Aquaminder', 'Aquaminder Replacement Filter Cartridge (3 pack)', 'Spares', {
    bulk: 249, wh: [0, 0, 0, 1850, 0], tags: ['Spares'],
  }),
  item('AQ-GLS1L', 'Aquaminder', 'Aquaminder Glass Bottle 1L', 'Bottles', {
    bulk: 489, tags: ['Borosilicate'],
  }),
  item('AQ-SLV', 'Aquaminder', 'Aquaminder Neoprene Bottle Sleeve', 'Accessories', {
    bulk: 99, corp: 119, gst: 5, wh: [0, 0, 0, 27500, 0], tags: ['Add-on'], moq: 100,
  }),

  // ── Timalfi ─────────────────────────────────────────────────────────
  item('TM-WALL12', 'Timalfi', 'Timalfi Silent Sweep Wall Clock 12"', 'Clocks', {
    bulk: 749, corp: 849, wh: [6400, 1100, 2300, 0, 400], tags: ['Silent Sweep', 'Logo Dial'],
  }),
  item('TM-DESK', 'Timalfi', 'Timalfi Wooden Desk Clock', 'Clocks', {
    bulk: 899, corp: 999, wh: [2100, 200, 0, 0, 60], tags: ['Wooden'],
  }),
  item('TM-WCHM', 'Timalfi', 'Timalfi Classic Analog Watch (Men)', 'Watches', {
    bulk: 1749, corp: 1999, wh: [1450, 150, 0, 0, 90],
    tags: ['Long Service Award'], video: true, moq: 25,
  }),
  item('TM-WCHW', 'Timalfi', 'Timalfi Rose Gold Watch (Women)', 'Watches', {
    bulk: 1849, corp: 2099, wh: [460, 50, 0, 0, 30], tags: ['Premium'], moq: 25,
  }),
  item('TM-PFC', 'Timalfi', 'Timalfi Photo Frame Clock', 'Home Decor', {
    wh: [85, 0, 0, 0, 0], tags: ['Limited'], moq: 10,
  }),
  item('TM-LAMP', 'Timalfi', 'Timalfi Table Lamp with Clock', 'Home Decor', {
    bulk: 2499, corp: 2799, tags: ['New Launch'], moq: 10,
  }),

  // ── Rico ────────────────────────────────────────────────────────────
  item('RC-BKP156', 'Rico', 'Rico Urban Laptop Backpack 15.6"', 'Bags', {
    bulk: 999, corp: 1149, wh: [5400, 700, 0, 0, 300], tags: ['Water Resistant', 'Corporate Gifting'],
  }),
  item('RC-DUF', 'Rico', 'Rico Weekender Duffel', 'Bags', {
    bulk: 1399, corp: 1599, wh: [1100, 180, 0, 0, 0], tags: ['Travel'], moq: 25,
  }),
  item('RC-SLING', 'Rico', 'Rico Anti-theft Sling', 'Bags', {
    bulk: 549, corp: 629, wh: [10400, 600, 800, 0, 200], tags: ['Anti-theft'],
  }),
  item('RC-POUCH', 'Rico', 'Rico Tech Pouch', 'Accessories', {
    bulk: 199, corp: 229, wh: [240, 0, 0, 0, 0], tags: ['Organiser'],
  }),
];
