import { count, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  banners,
  categories,
  coupons,
  platformSettings,
  productQuestions,
  productReviews,
  productVariants,
  products,
  sellers,
  users,
} from '../db/schema.ts';

const IMG_HERO = '/src/assets/images/hero_jaiora_showcase_1796146996681.jpg';
const IMG_PHONE = '/src/assets/images/product_flagship_phone_1796146997560.jpg';
const IMG_AUDIO = '/src/assets/images/product_audio_headphones_1796146997703.jpg';
const IMG_MENS = '/src/assets/images/product_mens_fashion_1796146999167.jpg';
const IMG_WOMENS = '/src/assets/images/product_womens_ethnic_1796146999884.jpg';
const IMG_HOME = '/src/assets/images/product_home_kitchen_1796147018879.jpg';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }
  seedPromise = runSeedIfEmpty().catch((err) => {
    seedPromise = null;
    console.error('Lazy seed error:', err);
    throw err;
  });
  return seedPromise;
}

async function runSeedIfEmpty(): Promise<void> {
  const existing = await db.select({ value: count() }).from(categories);
  if ((existing[0]?.value ?? 0) > 0) {
    return;
  }

  // 1. Seed 16 required categories
  const categoryData = [
    { name: 'Mobiles', slug: 'mobiles', description: '5G smartphones, flagships, and accessories', iconName: 'Smartphone', displayOrder: 1 },
    { name: 'Electronics', slug: 'electronics', description: 'Audio, laptops, wearables, and smart tech', iconName: 'Headphones', displayOrder: 2 },
    { name: 'Fashion', slug: 'fashion', description: 'Curated seasonal apparel across India', iconName: 'Shirt', displayOrder: 3 },
    { name: "Men's Fashion", slug: 'mens-fashion', description: 'Tailored overshirts, linen, denim, and ethnic wear', iconName: 'User', displayOrder: 4 },
    { name: "Women's Fashion", slug: 'womens-fashion', description: 'Handwoven kurtas, sarees, and contemporary apparel', iconName: 'Sparkles', displayOrder: 5 },
    { name: "Kids' Fashion", slug: 'kids-fashion', description: 'Soft organic cotton clothing for kids', iconName: 'Smile', displayOrder: 6 },
    { name: 'Home and Furniture', slug: 'home-furniture', description: 'Architectural decor, lighting, and solid wood furniture', iconName: 'Armchair', displayOrder: 7 },
    { name: 'Kitchen and Dining', slug: 'kitchen-dining', description: 'Pour-over kettles, stoneware, and culinary tools', iconName: 'Utensils', displayOrder: 8 },
    { name: 'Beauty and Personal Care', slug: 'beauty-personal-care', description: 'Botanical skincare, grooming, and clean fragrance', iconName: 'Droplets', displayOrder: 9 },
    { name: 'Grocery', slug: 'grocery', description: 'Single-origin coffee, artisanal teas, and pantry staples', iconName: 'ShoppingBasket', displayOrder: 10 },
    { name: 'Sports and Fitness', slug: 'sports-fitness', description: 'Training gear, yoga mats, and recovery tools', iconName: 'Dumbbell', displayOrder: 11 },
    { name: 'Books and Stationery', slug: 'books-stationery', description: 'Design monographs, Indian literature, and notebooks', iconName: 'BookOpen', displayOrder: 12 },
    { name: 'Toys and Baby Products', slug: 'toys-baby', description: 'Montessori wooden toys and infant essentials', iconName: 'Blocks', displayOrder: 13 },
    { name: 'Automotive Accessories', slug: 'automotive-accessories', description: 'Dash cams, car care kits, and organizers', iconName: 'Car', displayOrder: 14 },
    { name: 'Footwear', slug: 'footwear', description: 'Minimalist leather sneakers, loafers, and handcrafted kolhapuris', iconName: 'Footprints', displayOrder: 15 },
    { name: 'Watches and Accessories', slug: 'watches-accessories', description: 'Chronographs, titanium watches, and leather goods', iconName: 'Watch', displayOrder: 16 },
  ];

  const insertedCategories = await db
    .insert(categories)
    .values(categoryData)
    .onConflictDoNothing()
    .returning();

  const allCats = insertedCategories.length
    ? insertedCategories
    : await db.select().from(categories);
  const catBySlug = new Map(allCats.map((c) => [c.slug, c.id]));

  // 2. Seed catalog vendor user accounts (no hardcoded passwords — catalog owners only)
  const vendorUsers = [
    {
      uid: 'vendor_aarav_tech',
      fullName: 'Aarav Kulkarni',
      email: 'sellers+aarav@jaiora.in',
      phone: '+91 98450 11220',
      role: 'SELLER',
      authProvider: 'email',
      isEmailVerified: true,
    },
    {
      uid: 'vendor_vastra_loom',
      fullName: 'Meera Rathore',
      email: 'sellers+vastra@jaiora.in',
      phone: '+91 98290 44110',
      role: 'SELLER',
      authProvider: 'email',
      isEmailVerified: true,
    },
    {
      uid: 'vendor_kala_living',
      fullName: 'Rohan Deshmukh',
      email: 'sellers+kala@jaiora.in',
      phone: '+91 98201 77320',
      role: 'SELLER',
      authProvider: 'email',
      isEmailVerified: true,
    },
    {
      uid: 'vendor_deccan_pending',
      fullName: 'Ananya Reddy',
      email: 'sellers+deccan@jaiora.in',
      phone: '+91 98490 88210',
      role: 'CUSTOMER',
      authProvider: 'email',
      isEmailVerified: true,
    },
    {
      uid: 'customer_reviewer_priya',
      fullName: 'Priya Sharma',
      email: 'priya.sharma@example.in',
      phone: '+91 98111 22334',
      role: 'CUSTOMER',
      authProvider: 'email',
      isEmailVerified: true,
    },
  ];

  await db.insert(users).values(vendorUsers).onConflictDoNothing();
  const dbUsers = await db.select().from(users);
  const userByUid = new Map(dbUsers.map((u) => [u.uid, u]));

  const sellerSeeds = [
    {
      userId: userByUid.get('vendor_aarav_tech')!.id,
      businessName: 'Aarav Tech Studio',
      contactName: 'Aarav Kulkarni',
      email: 'sellers+aarav@jaiora.in',
      phone: '+91 98450 11220',
      businessAddress: '100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038',
      gstin: '29AABCA4521K1Z8',
      panNumber: 'AABCA4521K',
      bankAccountMask: 'XXXX-XXXX-4821',
      commissionRate: '8.00',
      approvalStatus: 'APPROVED',
      approvedAt: new Date(),
    },
    {
      userId: userByUid.get('vendor_vastra_loom')!.id,
      businessName: 'Vastra Loom Collective',
      contactName: 'Meera Rathore',
      email: 'sellers+vastra@jaiora.in',
      phone: '+91 98290 44110',
      businessAddress: 'Johari Bazaar, Pink City, Jaipur, Rajasthan 302003',
      gstin: '08AADCV8192M1Z2',
      panNumber: 'AADCV8192M',
      bankAccountMask: 'XXXX-XXXX-9104',
      commissionRate: '12.00',
      approvalStatus: 'APPROVED',
      approvedAt: new Date(),
    },
    {
      userId: userByUid.get('vendor_kala_living')!.id,
      businessName: 'Kala Living Atelier',
      contactName: 'Rohan Deshmukh',
      email: 'sellers+kala@jaiora.in',
      phone: '+91 98201 77320',
      businessAddress: 'Kala Ghoda, Fort, Mumbai, Maharashtra 400001',
      gstin: '27AAECK3901P1Z5',
      panNumber: 'AAECK3901P',
      bankAccountMask: 'XXXX-XXXX-7356',
      commissionRate: '10.00',
      approvalStatus: 'APPROVED',
      approvedAt: new Date(),
    },
    {
      userId: userByUid.get('vendor_deccan_pending')!.id,
      businessName: 'Deccan Home Crafts',
      contactName: 'Ananya Reddy',
      email: 'sellers+deccan@jaiora.in',
      phone: '+91 98490 88210',
      businessAddress: 'Jubilee Hills, Road No. 36, Hyderabad, Telangana 500033',
      gstin: '36AAECD7124Q1Z9',
      panNumber: 'AAECD7124Q',
      bankAccountMask: 'XXXX-XXXX-2219',
      commissionRate: '10.00',
      approvalStatus: 'PENDING',
    },
  ];

  await db.insert(sellers).values(sellerSeeds).onConflictDoNothing();
  const dbSellers = await db.select().from(sellers);
  const sellerByName = new Map(dbSellers.map((s) => [s.businessName, s.id]));

  const techSeller = sellerByName.get('Aarav Tech Studio')!;
  const fashionSeller = sellerByName.get('Vastra Loom Collective')!;
  const homeSeller = sellerByName.get('Kala Living Atelier')!;

  // 3. Seed 12 flagship multi-category INR products with rich specs & variants
  const productSeeds = [
    {
      sellerId: techSeller,
      categoryId: catBySlug.get('mobiles')!,
      name: 'Kora X1 Pro 5G Smartphone (256GB, Matte Graphite)',
      slug: 'kora-x1-pro-5g-graphite',
      brand: 'Kora Mobile',
      description:
        'Flagship 6.7-inch 120Hz LTPO AMOLED smartphone crafted with bead-blasted titanium rails, triple 50MP optical-stabilized camera array, and 5200mAh all-day silicon-carbon battery with 80W fast charging.',
      specifications: {
        Display: '6.7" 120Hz LTPO AMOLED (2800 nits)',
        Processor: 'Octa-Core 4nm Flagship SoC',
        Storage: '256GB UFS 4.0 · 12GB LPDDR5X RAM',
        Camera: '50MP Main + 48MP Ultrawide + 50MP 3x Telephoto',
        Battery: '5200mAh · 80W USB-C PD Fast Charge',
        Warranty: '1 Year Pan-India Doorstep Service',
      },
      originalPrice: '69999.00',
      discountedPrice: '54999.00',
      stock: 28,
      lowStockThreshold: 5,
      sku: 'JAI-MOB-001',
      primaryImage: IMG_PHONE,
      images: [IMG_PHONE, IMG_HERO],
      isFeatured: true,
      isFlashDeal: true,
      isTrending: true,
      isBestSeller: true,
      isNewArrival: true,
      ratingAvg: '4.80',
      ratingCount: 2,
      variants: [
        { color: 'Matte Graphite', size: '256GB / 12GB', sku: 'JAI-MOB-001-GR256', priceOverride: null, stock: 16 },
        { color: 'Titanium Silver', size: '512GB / 16GB', sku: 'JAI-MOB-001-SL512', priceOverride: '61999.00', stock: 12 },
      ],
    },
    {
      sellerId: techSeller,
      categoryId: catBySlug.get('electronics')!,
      name: 'Svara Studio ANC Wireless Headphones',
      slug: 'svara-studio-anc-headphones',
      brand: 'Svara Audio',
      description:
        'Precision-tuned 45mm beryllium drivers with adaptive hybrid active noise cancellation up to 44dB, anodized aluminum yoke, multipoint Bluetooth 5.4, and 52 hours of continuous playback.',
      specifications: {
        Drivers: '45mm Custom Beryllium Dynamic Drivers',
        'Noise Cancellation': 'Adaptive Hybrid ANC (44dB)',
        Battery: '52 Hours (ANC Off) · 38 Hours (ANC On)',
        Connectivity: 'Bluetooth 5.4 · USB-C Lossless Audio · 3.5mm',
        Weight: '268g Memory Foam Cushions',
      },
      originalPrice: '24990.00',
      discountedPrice: '16490.00',
      stock: 19,
      lowStockThreshold: 5,
      sku: 'JAI-ELC-002',
      primaryImage: IMG_AUDIO,
      images: [IMG_AUDIO, IMG_HERO],
      isFeatured: true,
      isFlashDeal: true,
      isTrending: true,
      isBestSeller: true,
      isNewArrival: false,
      ratingAvg: '4.70',
      ratingCount: 1,
      variants: [
        { color: 'Anodized Silver', size: 'Standard', sku: 'JAI-ELC-002-SLV', priceOverride: null, stock: 12 },
        { color: 'Charcoal Obsidian', size: 'Standard', sku: 'JAI-ELC-002-CHR', priceOverride: null, stock: 7 },
      ],
    },
    {
      sellerId: fashionSeller,
      categoryId: catBySlug.get('mens-fashion')!,
      name: 'Deccan Loom Indigo Cotton-Linen Overshirt',
      slug: 'deccan-loom-indigo-linen-overshirt',
      brand: 'Vastra Loom',
      description:
        'Breathable 60% Belgian flax linen and 40% organic combed cotton overshirt tailored in a clean structured silhouette with natural corozo buttons and reinforced French seams.',
      specifications: {
        Fabric: '60% Flax Linen, 40% Organic Cotton (210 GSM)',
        Fit: 'Relaxed Tailored Fit',
        Care: 'Cold gentle machine wash · Line dry in shade',
        Origin: 'Woven & Tailored in Jaipur, India',
      },
      originalPrice: '4499.00',
      discountedPrice: '2899.00',
      stock: 42,
      lowStockThreshold: 8,
      sku: 'JAI-MEN-003',
      primaryImage: IMG_MENS,
      images: [IMG_MENS, IMG_HERO],
      isFeatured: true,
      isFlashDeal: false,
      isTrending: true,
      isBestSeller: true,
      isNewArrival: true,
      ratingAvg: '4.60',
      ratingCount: 1,
      variants: [
        { color: 'Deep Indigo', size: 'M', sku: 'JAI-MEN-003-IND-M', priceOverride: null, stock: 15 },
        { color: 'Deep Indigo', size: 'L', sku: 'JAI-MEN-003-IND-L', priceOverride: null, stock: 18 },
        { color: 'Stone Sand', size: 'XL', sku: 'JAI-MEN-003-SND-XL', priceOverride: null, stock: 9 },
      ],
    },
    {
      sellerId: fashionSeller,
      categoryId: catBySlug.get('womens-fashion')!,
      name: 'Jaipur Handwoven Silk-Cotton Ikat Kurta & Dupatta Set',
      slug: 'jaipur-handwoven-ikat-kurta-set',
      brand: 'Vastra Loom',
      description:
        'Heirloom-grade royal indigo handwoven ikat kurta paired with an ivory zari-bordered silk-cotton dupatta. Lightweight drape engineered for festive gatherings and all-season comfort.',
      specifications: {
        Fabric: '70% Mulberry Silk Blend, 30% Handspun Cotton',
        Craft: 'Authentic Handloom Ikat & Woven Zari Border',
        Includes: 'Straight Kurta + 2.4m Zari Dupatta',
        Care: 'Dry Clean Recommended',
      },
      originalPrice: '8999.00',
      discountedPrice: '5899.00',
      stock: 14,
      lowStockThreshold: 5,
      sku: 'JAI-WMN-004',
      primaryImage: IMG_WOMENS,
      images: [IMG_WOMENS],
      isFeatured: true,
      isFlashDeal: true,
      isTrending: true,
      isBestSeller: true,
      isNewArrival: true,
      ratingAvg: '4.90',
      ratingCount: 1,
      variants: [
        { color: 'Royal Indigo & Ivory', size: 'S', sku: 'JAI-WMN-004-S', priceOverride: null, stock: 4 },
        { color: 'Royal Indigo & Ivory', size: 'M', sku: 'JAI-WMN-004-M', priceOverride: null, stock: 6 },
        { color: 'Royal Indigo & Ivory', size: 'L', sku: 'JAI-WMN-004-L', priceOverride: null, stock: 4 },
      ],
    },
    {
      sellerId: homeSeller,
      categoryId: catBySlug.get('kitchen-dining')!,
      name: 'Kala Pour-Over Kettle & Ceramic Stoneware Set (5-Piece)',
      slug: 'kala-pour-over-kettle-stoneware-set',
      brand: 'Kala Living',
      description:
        'Complete morning coffee ritual featuring a 900ml matte black stainless steel gooseneck kettle with walnut handle, two hand-glazed speckled stoneware mugs, creamer pitcher, and solid oak tray.',
      specifications: {
        Kettle: '900ml 304 Food-Grade Steel · Built-in Thermometer',
        Mugs: '2x 320ml High-Fire Glazed Stoneware (Dishwasher Safe)',
        Tray: 'FSC-Certified Solid White Oak (38cm x 24cm)',
        Compatibility: 'Induction, Gas, and Electric Stovetops',
      },
      originalPrice: '7499.00',
      discountedPrice: '4999.00',
      stock: 22,
      lowStockThreshold: 5,
      sku: 'JAI-KIT-005',
      primaryImage: IMG_HOME,
      images: [IMG_HOME],
      isFeatured: true,
      isFlashDeal: false,
      isTrending: true,
      isBestSeller: true,
      isNewArrival: false,
      ratingAvg: '4.80',
      ratingCount: 1,
      variants: [
        { color: 'Matte Black & Oak', size: '5-Piece Set', sku: 'JAI-KIT-005-BLK', priceOverride: null, stock: 22 },
      ],
    },
    {
      sellerId: techSeller,
      categoryId: catBySlug.get('watches-accessories')!,
      name: 'Vayu Grade-5 Titanium Chronograph Watch (40mm)',
      slug: 'vayu-titanium-chronograph-40mm',
      brand: 'Vayu Horology',
      description:
        'Featherlight Grade-5 brushed titanium 40mm case with anti-reflective sapphire crystal, Japanese mecha-quartz sweep chronograph movement, and 100m water resistance.',
      specifications: {
        'Case Material': 'Grade-5 Brushed Titanium (40mm x 10.6mm)',
        Crystal: 'Flat Sapphire with Dual AR Coating',
        Movement: 'Precision Mecha-Quartz Chronograph',
        'Water Resistance': '10 ATM / 100 Meters',
      },
      originalPrice: '21999.00',
      discountedPrice: '14999.00',
      stock: 4,
      lowStockThreshold: 5,
      sku: 'JAI-WTC-006',
      primaryImage: IMG_HERO,
      images: [IMG_HERO],
      isFeatured: true,
      isFlashDeal: true,
      isTrending: false,
      isBestSeller: true,
      isNewArrival: true,
      ratingAvg: '4.90',
      ratingCount: 1,
      variants: [
        { color: 'Slate Titanium', size: '40mm', sku: 'JAI-WTC-006-40', priceOverride: null, stock: 4 },
      ],
    },
    {
      sellerId: fashionSeller,
      categoryId: catBySlug.get('footwear')!,
      name: 'Nizam Full-Grain Minimalist Court Sneakers',
      slug: 'nizam-full-grain-court-sneakers',
      brand: 'Vastra Loom',
      description:
        'Full-grain Italian calfskin low-top court sneakers stitched onto Margom-style natural rubber cupsoles with breathable vegetable-tanned leather lining.',
      specifications: {
        Upper: 'Full-Grain Pebble-Free Leather',
        Sole: 'Sidewall-Stitched Natural Rubber Cupsole',
        Insole: 'Dual-Density Cork & Ortholite Cushion',
      },
      originalPrice: '6999.00',
      discountedPrice: '4499.00',
      stock: 17,
      lowStockThreshold: 5,
      sku: 'JAI-FTW-007',
      primaryImage: IMG_MENS,
      images: [IMG_MENS],
      isFeatured: false,
      isFlashDeal: false,
      isTrending: true,
      isBestSeller: false,
      isNewArrival: true,
      ratingAvg: '4.50',
      ratingCount: 1,
      variants: [
        { color: 'Chalk White', size: 'UK 8', sku: 'JAI-FTW-007-UK8', priceOverride: null, stock: 6 },
        { color: 'Chalk White', size: 'UK 9', sku: 'JAI-FTW-007-UK9', priceOverride: null, stock: 7 },
        { color: 'Chalk White', size: 'UK 10', sku: 'JAI-FTW-007-UK10', priceOverride: null, stock: 4 },
      ],
    },
    {
      sellerId: techSeller,
      categoryId: catBySlug.get('mobiles')!,
      name: 'Kora Air 5G (128GB, Slate Grey)',
      slug: 'kora-air-5g-slate-grey',
      brand: 'Kora Mobile',
      description:
        'Ultra-slim 7.2mm 5G smartphone engineered for everyday speed with 120Hz OLED display, dual OIS cameras, stereo speakers, and clean zero-bloat Android experience.',
      specifications: {
        Display: '6.5" 120Hz Full HD+ OLED',
        Storage: '128GB · 8GB RAM',
        Battery: '5000mAh · 45W Fast Charging',
      },
      originalPrice: '32999.00',
      discountedPrice: '24999.00',
      stock: 35,
      lowStockThreshold: 6,
      sku: 'JAI-MOB-008',
      primaryImage: IMG_PHONE,
      images: [IMG_PHONE],
      isFeatured: false,
      isFlashDeal: false,
      isTrending: true,
      isBestSeller: true,
      isNewArrival: false,
      ratingAvg: '4.60',
      ratingCount: 1,
      variants: [
        { color: 'Slate Grey', size: '128GB / 8GB', sku: 'JAI-MOB-008-128', priceOverride: null, stock: 20 },
        { color: 'Slate Grey', size: '256GB / 8GB', sku: 'JAI-MOB-008-256', priceOverride: '27999.00', stock: 15 },
      ],
    },
    {
      sellerId: homeSeller,
      categoryId: catBySlug.get('home-furniture')!,
      name: 'Atelier Solid White Oak Serving Console Tray & Carafe',
      slug: 'atelier-white-oak-tray-carafe',
      brand: 'Kala Living',
      description:
        'Architectural solid oak serving tray finished with food-safe matte beeswax oil, accompanied by a hand-thrown stoneware water carafe for dining tables and lounges.',
      specifications: {
        Material: 'Solid Kiln-Dried White Oak & Stoneware',
        Dimensions: '42cm x 28cm x 3.2cm',
        Finish: 'Natural Matte Beeswax Coat',
      },
      originalPrice: '3999.00',
      discountedPrice: '2699.00',
      stock: 3,
      lowStockThreshold: 5,
      sku: 'JAI-HOM-009',
      primaryImage: IMG_HOME,
      images: [IMG_HOME],
      isFeatured: false,
      isFlashDeal: true,
      isTrending: false,
      isBestSeller: false,
      isNewArrival: true,
      ratingAvg: '4.70',
      ratingCount: 1,
      variants: [
        { color: 'Natural White Oak', size: 'Large', sku: 'JAI-HOM-009-LG', priceOverride: null, stock: 3 },
      ],
    },
    {
      sellerId: techSeller,
      categoryId: catBySlug.get('electronics')!,
      name: 'Svara Pro Reference Wired & Wireless Studio Monitor Set',
      slug: 'svara-pro-reference-monitor-set',
      brand: 'Svara Audio',
      description:
        'Flat-response acoustic headphones engineered for creators, podcast studios, and lossless spatial audio enthusiasts with replaceable earpads and braided OFC cable.',
      specifications: {
        Impedance: '32 Ohms · Studio Tuned',
        'Frequency Range': '10Hz – 40,000Hz Hi-Res Certified',
        Accessories: 'Hard Travel Case + 2m Braided Studio Cable',
      },
      originalPrice: '18999.00',
      discountedPrice: '12999.00',
      stock: 15,
      lowStockThreshold: 4,
      sku: 'JAI-ELC-010',
      primaryImage: IMG_AUDIO,
      images: [IMG_AUDIO],
      isFeatured: false,
      isFlashDeal: false,
      isTrending: false,
      isBestSeller: false,
      isNewArrival: true,
      ratingAvg: '4.80',
      ratingCount: 1,
      variants: [
        { color: 'Brushed Steel', size: 'Standard', sku: 'JAI-ELC-010-STL', priceOverride: null, stock: 15 },
      ],
    },
    {
      sellerId: homeSeller,
      categoryId: catBySlug.get('grocery')!,
      name: 'Chikmagalur Single-Estate Arabica Pour-Over Roast (500g)',
      slug: 'chikmagalur-single-estate-arabica-500g',
      brand: 'Kala Pantry',
      description:
        'Small-batch medium-light washed Arabica beans harvested at 1,400m in Chikmagalur, Karnataka. Tasting notes of toasted almond, jaggery caramel, and bright mandarin.',
      specifications: {
        Origin: 'Chikmagalur, Karnataka (1,400m Elevation)',
        Roast: 'Medium-Light (Ideal for Pour-Over & AeroPress)',
        'Net Weight': '500g Nitrogen-Flushed Valve Pouch',
      },
      originalPrice: '1199.00',
      discountedPrice: '899.00',
      stock: 60,
      lowStockThreshold: 10,
      sku: 'JAI-GRC-011',
      primaryImage: IMG_HOME,
      images: [IMG_HOME],
      isFeatured: false,
      isFlashDeal: false,
      isTrending: true,
      isBestSeller: true,
      isNewArrival: false,
      ratingAvg: '4.90',
      ratingCount: 1,
      variants: [
        { color: 'Whole Beans', size: '500g', sku: 'JAI-GRC-011-WB', priceOverride: null, stock: 35 },
        { color: 'Pour-Over Grind', size: '500g', sku: 'JAI-GRC-011-PO', priceOverride: null, stock: 25 },
      ],
    },
    {
      sellerId: fashionSeller,
      categoryId: catBySlug.get('fashion')!,
      name: 'Sandstone Structured Organic Twill Chinos',
      slug: 'sandstone-structured-twill-chinos',
      brand: 'Vastra Loom',
      description:
        'Mid-weight 260 GSM organic cotton twill trousers with tailored taper, corozo waist closure, and enzyme stone-wash for broken-in softness from day one.',
      specifications: {
        Fabric: '98% Organic Cotton, 2% Elastane Twill',
        Fit: 'Modern Tapered Fit',
        Pockets: 'Deep Slant Front Pockets + Buttoned Welt Back',
      },
      originalPrice: '3499.00',
      discountedPrice: '2199.00',
      stock: 30,
      lowStockThreshold: 6,
      sku: 'JAI-FSH-012',
      primaryImage: IMG_MENS,
      images: [IMG_MENS],
      isFeatured: false,
      isFlashDeal: false,
      isTrending: false,
      isBestSeller: true,
      isNewArrival: false,
      ratingAvg: '4.60',
      ratingCount: 1,
      variants: [
        { color: 'Sandstone', size: '30', sku: 'JAI-FSH-012-30', priceOverride: null, stock: 10 },
        { color: 'Sandstone', size: '32', sku: 'JAI-FSH-012-32', priceOverride: null, stock: 12 },
        { color: 'Sandstone', size: '34', sku: 'JAI-FSH-012-34', priceOverride: null, stock: 8 },
      ],
    },
  ];

  const reviewerId = userByUid.get('customer_reviewer_priya')!.id;

  for (const item of productSeeds) {
    const { variants, specifications, ...restProduct } = item;
    const cleanSpecs: Record<string, string> = {};
    for (const [k, v] of Object.entries(specifications)) {
      if (typeof v === 'string') cleanSpecs[k] = v;
    }
    const inserted = await db
      .insert(products)
      .values({ ...restProduct, specifications: cleanSpecs })
      .onConflictDoNothing()
      .returning();

    const prod = inserted[0];
    if (!prod) continue;

    if (variants.length > 0) {
      await db.insert(productVariants).values(
        variants.map((v) => ({
          productId: prod.id,
          color: v.color,
          size: v.size,
          sku: v.sku,
          priceOverride: v.priceOverride,
          stock: v.stock,
        }))
      );
    }

    await db.insert(productReviews).values({
      productId: prod.id,
      userId: reviewerId,
      rating: 5,
      title: 'Outstanding finish and prompt Pan-India delivery',
      comment: `Quality exceeded expectations for ${prod.name}. Authentic packaging from the verified seller and delivered well ahead of schedule.`,
      isVerifiedPurchase: true,
    });

    await db.insert(productQuestions).values({
      productId: prod.id,
      userId: reviewerId,
      question: 'Does this include GST invoice and standard India return window?',
      answer:
        'Yes, every JAIORA order ships with a downloadable GST tax invoice and is covered by our 7-day easy return and replacement policy.',
      answeredAt: new Date(),
    });
  }

  // 4. Seed Coupons
  await db
    .insert(coupons)
    .values([
      {
        code: 'WELCOME10',
        title: '10% off up to ₹1,000 on orders above ₹999',
        discountType: 'PERCENT',
        discountValue: '10.00',
        minOrderAmount: '999.00',
        maxDiscount: '1000.00',
        usageLimit: 1000,
        isActive: true,
      },
      {
        code: 'JAIORA500',
        title: 'Flat ₹500 off on orders above ₹3,999',
        discountType: 'FLAT',
        discountValue: '500.00',
        minOrderAmount: '3999.00',
        maxDiscount: '500.00',
        usageLimit: 500,
        isActive: true,
      },
      {
        code: 'FESTIVE15',
        title: '15% off up to ₹2,000 on orders above ₹2,499',
        discountType: 'PERCENT',
        discountValue: '15.00',
        minOrderAmount: '2499.00',
        maxDiscount: '2000.00',
        usageLimit: 300,
        isActive: true,
      },
    ])
    .onConflictDoNothing();

  // 5. Seed Promotional Banners
  await db
    .insert(banners)
    .values([
      {
        title: 'Crafted essentials, verified Indian sellers.',
        subtitle:
          'Discover flagship electronics, handwoven textiles, and architectural homeware with transparent INR pricing and Pan-India delivery.',
        ctaLabel: 'Explore Collection',
        ctaLink: '/catalog',
        imageUrl: IMG_HERO,
        placement: 'HERO',
        isActive: true,
        displayOrder: 1,
      },
    ])
    .onConflictDoNothing();

  // 6. Seed Platform Settings & Editable Legal/Business Pages
  const defaultSettings: Array<{ key: string; value: string }> = [
    { key: 'default_commission_rate', value: '10.00' },
    { key: 'free_delivery_threshold', value: '499' },
    { key: 'standard_delivery_fee', value: '49' },
    { key: 'gst_rate_percent', value: '18' },
    { key: 'support_email', value: 'support@jaiora.in' },
    { key: 'support_phone', value: '+91 80 4123 9800' },
    {
      key: 'page_about',
      value:
        'JAIORA ("Discover More. Shop Better.") is a modern Indian multi-vendor e-commerce marketplace connecting discerning shoppers directly with verified electronics brands, handloom cooperatives, and independent homeware ateliers across India. Every seller undergoes manual review before listing, and every order is backed by transparent pricing in INR (₹), order tracking, and dedicated support.',
    },
    {
      key: 'page_contact',
      value:
        'Customer & Seller Support Desk\nEmail: support@jaiora.in\nPhone: +91 80 4123 9800 (Mon–Sat, 9:00 AM – 8:00 PM IST)\nRegistered Office: JAIORA Commerce Technologies, Indiranagar 100ft Road, Bengaluru, Karnataka 560038.\nFor order-specific issues, please raise a ticket from Support Tickets for priority tracking.',
    },
    {
      key: 'page_privacy',
      value:
        'JAIORA respects customer and seller privacy. We collect only the information required to authenticate accounts, fulfill deliveries, calculate taxes, and resolve support tickets. Passwords are stored exclusively as salted cryptographic hashes, and Phase 1 simulated payments never collect real card credentials. You may request profile updates or account deactivation at any time.',
    },
    {
      key: 'page_terms',
      value:
        'By placing an order on JAIORA, buyers agree to provide accurate delivery addresses and contact information. All prices are displayed in Indian Rupees (₹) inclusive of applicable disclosures. Orders containing items from multiple sellers generate seller-specific fulfillment records so each item dispatches without unnecessary delay.',
    },
    {
      key: 'page_shipping',
      value:
        'Orders above ₹499 qualify for complimentary standard Pan-India delivery. Orders below ₹499 incur a flat ₹49 shipping fee. Metro cities typically receive deliveries in 2–4 business days; non-metro pin codes in 4–7 business days. Live status updates are recorded at every stage from Order Confirmed through Delivered.',
    },
    {
      key: 'page_cancellation',
      value:
        'Customers may request cancellation directly from Order Details any time before the parcel reaches Shipped status. Approved cancellations on prepaid orders initiate an automatic refund record; Cash on Delivery orders are cancelled with zero fee.',
    },
    {
      key: 'page_returns',
      value:
        'Eligible items may be returned or replaced within 7 days of delivery in unused condition with original tags and invoice. Once a return request is approved by JAIORA administration, refund adjustments are logged transparently in both the customer order timeline and the seller financial ledger.',
    },
    {
      key: 'page_seller_terms',
      value:
        'Sellers on JAIORA must complete business verification and receive Admin approval prior to publishing listings. Platform commissions are calculated per seller sub-order at the seller’s agreed rate. All earnings, commission fees, refund adjustments, and manually recorded payouts are tracked in an immutable auditable ledger. Recorded payouts in Phase 1 represent manual settlement entries and do not execute automatic bank transfers.',
    },
    {
      key: 'page_faq',
      value:
        'Q: How do online payments work during Phase 1?\nA: JAIORA provides a clearly labeled Simulated Online Payment Gateway (supporting success, failure, and cancel testing) alongside Cash on Delivery (COD). No real card numbers are collected.\n\nQ: How do multi-seller orders work?\nA: If your cart contains items from two different sellers, JAIORA creates one parent customer order and separate seller fulfillment records so each vendor can pack and ship independently.\n\nQ: How can I become a JAIORA Seller?\nA: Click "Sell on JAIORA", submit your business details, and once approved by an Admin, you gain immediate access to the Seller Hub.',
    },
  ];

  await db.insert(platformSettings).values(defaultSettings).onConflictDoNothing();
}

export async function getPlatformSettingMap(): Promise<Record<string, string>> {
  const rows = await db.select().from(platformSettings);
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}

export async function getSettingNumber(key: string, fallback: number): Promise<number> {
  const rows = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.key, key))
    .limit(1);
  if (!rows[0]) return fallback;
  const parsed = Number(rows[0].value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
