import React, { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from 'firebase/auth';
import { 
  ShoppingBag, Search, Sun, Moon, Star, ShieldCheck, Tag, ExternalLink, 
  Menu, X, Lock, Plus, Trash2, Edit, Check, ChevronRight, Zap
} from 'lucide-react';

// --- Firebase Initialization ---
const isCanvas = typeof __firebase_config !== 'undefined';
const firebaseConfig = isCanvas ? JSON.parse(__firebase_config) : {
  apiKey: "AIzaSyAEuuiYVNaGBVUf4zdVOsWo9-syEWX0TGI",
  authDomain: "shop-hub-c2be8.firebaseapp.com",
  projectId: "shop-hub-c2be8",
  storageBucket: "shop-hub-c2be8.appspot.com",
  messagingSenderId: "567011114315",
  appId: "1:567011114315:web:4d10895a6c84a03c37fcce"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'shophub-default-id';

const getProductsCollection = () => {
  return isCanvas 
    ? collection(db, 'artifacts', appId, 'public', 'data', 'products') 
    : collection(db, 'products'); 
};

const getProductDoc = (id) => {
  return isCanvas 
    ? doc(db, 'artifacts', appId, 'public', 'data', 'products', id) 
    : doc(db, 'products', id); 
};

const CATEGORIES = ["All", "Tech Gadgets", "Accessories", "Gaming", "Home Essentials", "Smart Devices", "Fashion"];

// --- Reusable Product Card Component (White screen error fixed by moving this outside) ---
function ProductCard({ product }) {
  return (
    <div className="group bg-white dark:bg-slate-800 rounded-3xl overflow-hidden shadow-sm hover:shadow-2xl transition-all duration-500 border border-gray-100 dark:border-slate-700 flex flex-col h-full transform hover:-translate-y-1">
      
      {/* Image Container */}
      <div className="relative aspect-[4/3] overflow-hidden bg-gray-100 dark:bg-slate-900">
        {product.discountBadge && (
          <div className="absolute top-3 left-3 z-10 bg-red-500 text-white text-xs font-bold px-3 py-1 rounded-full shadow-lg flex items-center">
            <Tag className="w-3 h-3 mr-1" /> {product.discountBadge}
          </div>
        )}
        <div className="absolute top-3 right-3 z-10 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm rounded-full p-1.5 flex items-center shadow-sm">
          <Star className="w-3 h-3 text-yellow-500 fill-yellow-500 mr-1" />
          <span className="text-xs font-bold text-gray-900 dark:text-white">{product.rating}</span>
        </div>
        <img 
          src={product.imageUrl} 
          alt={product.title} 
          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
          onError={(e) => { e.target.src = 'https://placehold.co/600x400?text=Image+Unavailable'; }}
        />
        {/* Glass overlay on hover */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
      </div>

      {/* Content Container */}
      <div className="p-6 flex flex-col flex-grow">
        <div className="text-xs text-blue-600 dark:text-blue-400 font-semibold uppercase tracking-wider mb-2">
          {product.category}
        </div>
        <h3 className="text-lg font-bold mb-2 line-clamp-1 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
          {product.title}
        </h3>
        <p className="text-gray-500 dark:text-gray-400 text-sm mb-4 line-clamp-2 flex-grow">
          {product.description}
        </p>
        
        <div className="flex items-center justify-between mt-auto pt-4 border-t border-gray-100 dark:border-slate-700">
          <div className="text-2xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-purple-600 dark:from-blue-400 dark:to-purple-400">
            ₹{parseFloat(product.price).toLocaleString('en-IN')}
          </div>
          <a 
            href={product.affiliateLink} 
            target="_blank" 
            rel="noopener noreferrer"
            className="bg-gray-900 dark:bg-white text-white dark:text-gray-900 px-5 py-2.5 rounded-xl font-bold text-sm shadow-md hover:shadow-lg transform hover:scale-105 transition-all flex items-center justify-center"
          >
            Buy Now <ExternalLink className="ml-1.5 w-4 h-4" />
          </a>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  // Global State
  const [user, setUser] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState(''); 
  
  // UI State
  const [darkMode, setDarkMode] = useState(true); 
  const [currentView, setCurrentView] = useState('home'); 
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  // Filtering & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  
  // Admin Auth State
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [adminError, setAdminError] = useState('');

  // Admin Form State
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    title: '', description: '', price: '', discountBadge: '', 
    rating: '5', imageUrl: '', affiliateLink: '', category: 'Tech Gadgets'
  });
  const [isAutoFilling, setIsAutoFilling] = useState(false);

  // Logo click counter
  const clickCountRef = useRef(0);
  const clickTimeoutRef = useRef(null);

  // --- 1. Authentication ---
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Auth error:", err);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  // --- 2. Data Fetching ---
  useEffect(() => {
    // Wait for auth on Canvas
    if (isCanvas && !user) {
      return;
    }
    
    setLoading(true);
    setDbError('');
    
    const productsRef = getProductsCollection();
    
    const unsubscribe = onSnapshot(productsRef, (snapshot) => {
      const data = snapshot.docs.map(document => ({
        id: document.id,
        ...document.data()
      }));
      data.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setProducts(data);
      setLoading(false);
    }, (error) => {
      console.error("Firestore error:", error);
      setDbError(error.message);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  // --- Theme Management ---
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // --- Derived State (Filtering) ---
  const filteredProducts = useMemo(() => {
    return products.filter(product => {
      const matchesSearch = product.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            product.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === 'All' || product.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [products, searchQuery, selectedCategory]);

  const trendingProducts = useMemo(() => products.slice(0, 4), [products]);

  // --- Admin Functions ---
  const handleLogoClick = (e) => {
    e.preventDefault();
    clickCountRef.current += 1;
    
    if (clickTimeoutRef.current) {
      clearTimeout(clickTimeoutRef.current);
    }
    
    if (clickCountRef.current >= 8) {
      setCurrentView('admin');
      clickCountRef.current = 0; 
    } else {
      clickTimeoutRef.current = setTimeout(() => {
        if (clickCountRef.current < 3 && currentView !== 'admin') {
          setCurrentView('home');
        }
        clickCountRef.current = 0;
      }, 1000);
    }
  };

  const handleAdminLogin = (e) => {
    e.preventDefault();
    if (adminPassword === 'Raj@748961') { 
      setIsAdminAuthenticated(true);
      setAdminError('');
    } else {
      setAdminError('Invalid password. Kripya sahi password dalein.');
    }
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleAutoFill = () => {
    if (!formData.affiliateLink || !formData.affiliateLink.includes('amazon')) {
      alert("Kripya pehle ek valid Amazon link dalein!");
      return;
    }
    setIsAutoFilling(true);
    
    // Amazon link se product title aur image extract karne ka logic
    setTimeout(() => {
      try {
        const urlObj = new URL(formData.affiliateLink);
        const pathParts = urlObj.pathname.split('/');
        let extractedTitle = "Amazon Product";
        let asin = ""; // Amazon Standard Identification Number
        
        // Title nikalna
        if (pathParts.length > 1 && pathParts[1] !== 'dp' && pathParts[1] !== 'gp') {
           extractedTitle = decodeURIComponent(pathParts[1].replace(/-/g, ' '));
        }

        // URL se ASIN (Product ID) nikalne ki koshish karna
        for (let i = 0; i < pathParts.length; i++) {
          if (pathParts[i] === 'dp' || pathParts[i] === 'product') {
            if (pathParts[i+1]) {
              asin = pathParts[i+1].split('?')[0]; // Query parameters hata do
              break;
            }
          }
        }
        
        // Agar ASIN nahi mila, par /gp/product/ASIN format me hai
        if (!asin) {
           const gpIndex = pathParts.indexOf('gp');
           if(gpIndex !== -1 && pathParts[gpIndex + 1] === 'product' && pathParts[gpIndex + 2]){
             asin = pathParts[gpIndex + 2].split('?')[0];
           }
        }

        // Image URL banana (Amazon ke open image server se)
        let generatedImageUrl = "https://placehold.co/600x400?text=Amazon+Product";
        if (asin && asin.length >= 10) {
           generatedImageUrl = `https://images-na.ssl-images-amazon.com/images/P/${asin}.01._SCLZZZZZZZ_.jpg`;
        }

        // Category Auto-Detect Logic (Smart Keyword Detection)
        let detectedCategory = "Tech Gadgets"; // Default category
        const lowerTitle = extractedTitle.toLowerCase(); // Moved declaration up
        
        if (lowerTitle.match(/game|gaming|playstation|xbox|nintendo|keyboard|mouse/)) {
          detectedCategory = "Gaming";
        } else if (lowerTitle.match(/smart|watch|alexa|echo|bulb|wifi|camera/)) {
          detectedCategory = "Smart Devices";
        } else if (lowerTitle.match(/shirt|shoes|wear|bag|clothing|fashion|apparel|dress/)) {
          detectedCategory = "Fashion";
        } else if (lowerTitle.match(/home|kitchen|decor|light|cleaning|vacuum|bed|cook/)) {
          detectedCategory = "Home Essentials";
        } else if (lowerTitle.match(/cover|case|protector|stand|mount|glass/)) {
          detectedCategory = "Accessories";
        } else if (lowerTitle.match(/phone|laptop|earbuds|headphones|bluetooth|speaker|usb|charger|cable/)) {
          detectedCategory = "Tech Gadgets";
        }

        setFormData(prev => ({
          ...prev,
          title: extractedTitle,
          description: "Yeh details auto-fetch ki gayi hain. Aap inhe apne hisaab se edit kar sakte hain.",
          price: "1999", 
          imageUrl: generatedImageUrl, 
          discountBadge: "Sale",
          category: detectedCategory
        }));
      } catch(e) {
        console.error("URL parse error:", e);
      }
      setIsAutoFilling(false);
    }, 1000);
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    
    const productsRef = getProductsCollection();
    const productData = {
      ...formData,
      price: parseFloat(formData.price) || 0,
      rating: parseFloat(formData.rating) || 5,
      updatedAt: Date.now()
    };

    try {
      if (editingId) {
        await updateDoc(getProductDoc(editingId), productData);
      } else {
        await addDoc(productsRef, { ...productData, createdAt: Date.now() });
      }
      setFormData({
        title: '', description: '', price: '', discountBadge: '', 
        rating: '5', imageUrl: '', affiliateLink: '', category: 'Tech Gadgets'
      });
      setEditingId(null);
    } catch (err) {
      console.error("Error saving product:", err);
      alert("Save nahi ho raha: Apne Firebase Firestore Rules check karein.");
    }
  };

  const editProduct = (product) => {
    setFormData(product);
    setEditingId(product.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteProduct = async (id) => {
    if (!window.confirm("Are you sure you want to delete this product?")) return;
    try {
      await deleteDoc(getProductDoc(id));
    } catch (err) {
      console.error("Error deleting:", err);
      alert("Delete nahi ho raha: Apne Firebase Firestore Rules check karein.");
    }
  };

  const seedMockData = async () => {
    const mockData = [
      {
        title: "Pro Noise-Cancelling Headphones",
        description: "Immersive sound experience with active noise cancellation and 40h battery.",
        price: 199.99,
        discountBadge: "20% OFF",
        rating: 4.8,
        imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&q=80",
        affiliateLink: "https://amazon.com",
        category: "Tech Gadgets",
        createdAt: Date.now()
      },
      {
        title: "Smart Fitness Watch",
        description: "Track your health, heart rate, and workouts with this sleek smartwatch.",
        price: 129.50,
        discountBadge: "HOT DEAL",
        rating: 4.5,
        imageUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&q=80",
        affiliateLink: "https://amazon.com",
        category: "Smart Devices",
        createdAt: Date.now() - 1000
      }
    ];

    const productsRef = getProductsCollection();
    for (const item of mockData) {
      await addDoc(productsRef, item);
    }
  };

  return (
    <div className={`min-h-screen font-sans transition-colors duration-300 ${darkMode ? 'dark bg-[#0f172a] text-white' : 'bg-gray-50 text-gray-900'}`}>
      
      {/* Navigation */}
      <nav className="sticky top-0 z-50 backdrop-blur-xl bg-white/70 dark:bg-slate-900/80 border-b border-gray-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            
            {/* Logo */}
            <div 
              className="flex items-center cursor-pointer select-none" 
              onClick={handleLogoClick} 
              title="Click 3 times for Admin"
            >
              <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-2 rounded-xl text-white mr-3 shadow-lg shadow-blue-500/30">
                <ShoppingBag size={24} />
              </div>
              <span className="font-extrabold text-2xl tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-purple-600 dark:from-blue-400 dark:to-purple-400">
                Shop Hub
              </span>
            </div>

            {/* Desktop Menu */}
            <div className="hidden md:flex items-center space-x-8">
              <button onClick={() => setCurrentView('home')} className={`font-medium transition-colors hover:text-blue-600 dark:hover:text-blue-400 ${currentView === 'home' ? 'text-blue-600 dark:text-blue-400' : ''}`}>Home</button>
              <button onClick={() => setCurrentView('home')} className="font-medium transition-colors hover:text-blue-600 dark:hover:text-blue-400">Categories</button>
              <button onClick={() => setCurrentView('home')} className="font-medium transition-colors hover:text-blue-600 dark:hover:text-blue-400">Deals</button>
            </div>

            {/* Search & Actions */}
            <div className="hidden md:flex items-center space-x-4">
              <div className="relative group">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input 
                  type="text" 
                  placeholder="Products search karein..." 
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setCurrentView('home'); }}
                  className="pl-10 pr-4 py-2 rounded-full bg-gray-100 dark:bg-slate-800 border-none focus:ring-2 focus:ring-blue-500 text-sm w-64 transition-all duration-300 outline-none"
                />
              </div>
              
              <button onClick={() => setDarkMode(!darkMode)} className="p-2 rounded-full hover:bg-gray-200 dark:hover:bg-slate-800 transition-colors">
                {darkMode ? <Sun size={20} className="text-yellow-400" /> : <Moon size={20} className="text-slate-700" />}
              </button>
            </div>

            {/* Mobile Menu Button */}
            <div className="md:hidden flex items-center space-x-4">
              <button onClick={() => setDarkMode(!darkMode)} className="p-2">
                {darkMode ? <Sun size={20} className="text-yellow-400" /> : <Moon size={20} />}
              </button>
              <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}>
                {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu Dropdown */}
        {isMobileMenuOpen && (
          <div className="md:hidden bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 p-4 space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input 
                type="text" 
                placeholder="Search..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 pr-4 py-3 rounded-xl bg-gray-100 dark:bg-slate-800 w-full focus:outline-none"
              />
            </div>
            <button onClick={() => { setCurrentView('home'); setIsMobileMenuOpen(false); }} className="block w-full text-left font-medium py-2">Home</button>
            <button onClick={() => { setCurrentView('admin'); setIsMobileMenuOpen(false); }} className="block w-full text-left font-medium py-2 text-blue-600 dark:text-blue-400 flex items-center">
              Admin Access <Lock size={14} className="ml-2" />
            </button>
          </div>
        )}
      </nav>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* --- ERROR MESSAGE BOX --- */}
        {dbError && (
          <div className="bg-red-500/10 border border-red-500 text-red-500 px-4 py-4 rounded-xl mb-8 flex flex-col sm:flex-row items-start sm:items-center justify-between">
            <div>
              <strong className="font-bold text-lg block mb-1">Database Connection Error!</strong>
              <span className="block text-sm">
                Aapke Firebase account se data nahi aa raha hai. Error: <span className="font-mono text-red-400 bg-red-500/10 px-1 rounded">{dbError}</span>
              </span>
            </div>
            <div className="mt-4 sm:mt-0 text-sm bg-red-500/20 p-3 rounded-lg max-w-sm">
              <span className="font-bold block mb-1">Kaise theek karein?</span>
              1. Apne Firebase Console mein jayen.<br/>
              2. <strong>Firestore Database</strong> {'->'} <strong>Rules</strong> par click karein.<br/>
              3. Rules ko <code>allow read, write: if true;</code> kar ke Publish karein.
            </div>
          </div>
        )}

        {/* --- LOADING STATE --- */}
        {loading && !dbError && (
          <div className="flex justify-center items-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-600"></div>
          </div>
        )}

        {/* --- HOME VIEW --- */}
        {!loading && !dbError && currentView === 'home' && (
          <div className="space-y-16">
            
            {/* Hero Section */}
            {!searchQuery && selectedCategory === 'All' && (
              <section className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-indigo-900 via-purple-900 to-slate-900 border border-white/10 shadow-2xl">
                <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?q=80&w=2070')] bg-cover bg-center opacity-20 mix-blend-overlay"></div>
                <div className="relative z-10 px-6 py-20 sm:py-32 sm:px-12 lg:px-20 text-center sm:text-left flex flex-col sm:flex-row items-center justify-between">
                  <div className="max-w-2xl text-white">
                    <div className="inline-flex items-center space-x-2 bg-white/10 backdrop-blur-md rounded-full px-4 py-1.5 mb-6 border border-white/20">
                      <Zap className="w-4 h-4 text-yellow-400" />
                      <span className="text-sm font-medium tracking-wide">Daily Updated Deals</span>
                    </div>
                    <h1 className="text-5xl sm:text-6xl font-extrabold tracking-tight mb-6 leading-tight">
                      Best Deals & <br className="hidden sm:block"/> <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-400">Trending Products</span>
                    </h1>
                    <p className="text-lg sm:text-xl text-gray-300 mb-10 max-w-xl">
                      Discover hand-picked, premium products across tech, fashion, and home essentials. Your hub for the best Amazon finds.
                    </p>
                    <a href="#products-section" className="inline-flex items-center justify-center px-8 py-4 text-base font-bold text-white bg-gradient-to-r from-blue-600 to-purple-600 rounded-full hover:scale-105 hover:shadow-[0_0_30px_rgba(79,70,229,0.5)] transition-all duration-300">
                      Explore Products
                      <ChevronRight className="ml-2 w-5 h-5" />
                    </a>
                  </div>
                </div>
              </section>
            )}

            {/* Trending / Featured Slider */}
            {!searchQuery && selectedCategory === 'All' && trendingProducts.length > 0 && (
              <section id="trending">
                <div className="flex items-center justify-between mb-8">
                  <h2 className="text-2xl font-bold flex items-center">
                    <Zap className="w-6 h-6 mr-2 text-yellow-500" /> Top Amazon Picks
                  </h2>
                </div>
                <div className="flex overflow-x-auto gap-6 pb-8 snap-x snap-mandatory hide-scrollbar">
                  {trendingProducts.map(product => (
                    <div key={`trending-${product.id}`} className="snap-start min-w-[280px] sm:min-w-[320px] max-w-[320px] flex-shrink-0">
                      <ProductCard product={product} />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Categories & Main Grid */}
            <section id="products-section" className="pt-8 scroll-mt-24">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
                <h2 className="text-3xl font-bold">
                  {searchQuery ? `Search Results for "${searchQuery}"` : selectedCategory === 'All' ? 'Explore All Categories' : selectedCategory}
                </h2>
                
                {/* Category Filter */}
                <div id="categories" className="flex overflow-x-auto gap-2 pb-2 hide-scrollbar">
                  {CATEGORIES.map(cat => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`whitespace-nowrap px-5 py-2 rounded-full text-sm font-medium transition-all ${
                        selectedCategory === cat 
                          ? 'bg-blue-600 text-white shadow-md' 
                          : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 border border-gray-200 dark:border-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Product Grid */}
              {filteredProducts.length === 0 ? (
                <div className="text-center py-20 bg-white dark:bg-slate-800 rounded-3xl border border-gray-100 dark:border-slate-700">
                  <div className="mx-auto w-24 h-24 bg-gray-100 dark:bg-slate-700 rounded-full flex items-center justify-center mb-6">
                    <Search className="w-10 h-10 text-gray-400" />
                  </div>
                  <h3 className="text-2xl font-bold mb-2">No products found</h3>
                  <p className="text-gray-500 dark:text-gray-400 mb-6">Try adjusting your search or category filter.</p>
                  <button 
                    onClick={() => {setSearchQuery(''); setSelectedCategory('All');}}
                    className="px-6 py-2 bg-blue-600 text-white rounded-full hover:bg-blue-700 transition-colors"
                  >
                    Clear Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                  {filteredProducts.map(product => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* --- ADMIN VIEW --- */}
        {!loading && !dbError && currentView === 'admin' && (
          <div className="max-w-5xl mx-auto">
            
            {!isAdminAuthenticated ? (
              // Login Screen
              <div className="flex items-center justify-center min-h-[60vh]">
                <div className="bg-white dark:bg-slate-800 p-8 rounded-3xl shadow-xl border border-gray-100 dark:border-slate-700 w-full max-w-md text-center">
                  <div className="mx-auto w-16 h-16 bg-blue-100 dark:bg-blue-900/50 rounded-full flex items-center justify-center mb-6 text-blue-600 dark:text-blue-400">
                    <Lock size={32} />
                  </div>
                  <h2 className="text-2xl font-bold mb-2">Admin Access</h2>
                  <p className="text-gray-500 dark:text-gray-400 mb-8 text-sm">Product manage karne ke liye password dalein.</p>
                  
                  <form onSubmit={handleAdminLogin} className="space-y-4">
                    <input 
                      type="password" 
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                      required
                    />
                    {adminError && <p className="text-red-500 text-sm text-left">{adminError}</p>}
                    <button type="submit" className="w-full py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white font-bold rounded-xl hover:opacity-90 transition-opacity">
                      Unlock Dashboard
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              // Admin Dashboard
              <div className="space-y-8 animate-fade-in">
                
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-gray-200 dark:border-slate-700 pb-6">
                  <div>
                    <h2 className="text-3xl font-bold flex items-center">
                      <ShieldCheck className="mr-3 text-blue-500" size={32}/> 
                      Admin Dashboard
                    </h2>
                    <p className="text-gray-500 dark:text-gray-400 mt-1">Manage your affiliate products.</p>
                  </div>
                  <div className="flex gap-4">
                     {products.length === 0 && (
                      <button onClick={seedMockData} className="px-4 py-2 bg-purple-600/20 text-purple-600 dark:text-purple-400 font-medium rounded-lg hover:bg-purple-600/30 transition-colors flex items-center">
                        <Zap size={18} className="mr-2" /> Load Demo Data
                      </button>
                    )}
                    <button onClick={() => {setIsAdminAuthenticated(false); setAdminPassword('');}} className="px-4 py-2 bg-gray-200 dark:bg-slate-800 text-gray-700 dark:text-gray-300 font-medium rounded-lg hover:bg-gray-300 dark:hover:bg-slate-700 transition-colors">
                      Lock Panel
                    </button>
                  </div>
                </div>

                {/* Form Section */}
                <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 md:p-8 shadow-lg border border-gray-100 dark:border-slate-700">
                  <h3 className="text-xl font-bold mb-6 flex items-center">
                    {editingId ? <><Edit className="mr-2 w-5 h-5"/> Edit Product</> : <><Plus className="mr-2 w-5 h-5"/> Add New Product</>}
                  </h3>
                  
                  <form onSubmit={saveProduct} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    
                    <div className="space-y-2 md:col-span-2">
                      <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Amazon Affiliate Link</label>
                      <div className="flex gap-2">
                        <input name="affiliateLink" value={formData.affiliateLink} onChange={handleFormChange} required type="url" className="flex-1 p-3 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none" placeholder="https://amzn.to/... ya amazon.in/..."/>
                        <button type="button" onClick={handleAutoFill} disabled={isAutoFilling} className="px-6 py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors whitespace-nowrap disabled:opacity-50 flex items-center">
                          {isAutoFilling ? 'Fetching...' : 'Auto-Fill Details'}
                        </button>
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">Pehle link dalein fir 'Auto-Fill Details' dabayein product ka naam URL se nikalne ke liye.</p>
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Product Title</label>
                      <input name="title" value={formData.title} onChange={handleFormChange} required className="w-full p-3 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none" placeholder="e.g. Sony WH-1000XM5"/>
                    </div>
                    
                    <div className="space-y-2 md:col-span-2">
                      <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Short Description</label>
                      <textarea name="description" value={formData.description} onChange={handleFormChange} required rows="2" className="w-full p-3 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Highlight key features..."></textarea>
                    </div>

                    <div className="grid grid-cols-2 gap-6 md:col-span-2">
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Price (₹)</label>
                        <input name="price" value={formData.price} onChange={handleFormChange} required type="number" step="1" className="w-full p-3 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none" placeholder="1999"/>
                      </div>
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Category</label>
                        <select name="category" value={formData.category} onChange={handleFormChange} className="w-full p-3 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none">
                          {CATEGORIES.filter(c => c !== 'All').map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-6 md:col-span-2">
                      <div className="space-y-2">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Image URL</label>
                        <input name="imageUrl" value={formData.imageUrl} onChange={handleFormChange} required type="url" className="w-full p-3 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none" placeholder="https://..."/>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Badge Text (Optional)</label>
                          <input name="discountBadge" value={formData.discountBadge} onChange={handleFormChange} className="w-full p-3 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none" placeholder="e.g. 20% OFF"/>
                        </div>
                        <div className="space-y-2">
                          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Rating (1-5)</label>
                          <input name="rating" value={formData.rating} onChange={handleFormChange} required type="number" min="1" max="5" step="0.1" className="w-full p-3 rounded-xl bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500 outline-none"/>
                        </div>
                      </div>
                    </div>

                    <div className="md:col-span-2 pt-4 flex justify-end gap-4 border-t border-gray-100 dark:border-slate-700">
                      {editingId && (
                        <button type="button" onClick={() => {setEditingId(null); setFormData({title: '', description: '', price: '', discountBadge: '', rating: '5', imageUrl: '', affiliateLink: '', category: 'Tech Gadgets'})}} className="px-6 py-3 font-medium rounded-xl text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-700 transition-colors">
                          Cancel
                        </button>
                      )}
                      <button type="submit" className="px-8 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 transition-colors shadow-lg shadow-blue-500/30 flex items-center">
                        {editingId ? <><Check className="mr-2 w-5 h-5"/> Update Product</> : <><Plus className="mr-2 w-5 h-5"/> Publish Product</>}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Product List Table */}
                <div className="bg-white dark:bg-slate-800 rounded-3xl shadow-lg border border-gray-100 dark:border-slate-700 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-gray-50 dark:bg-slate-900/50 text-gray-500 dark:text-gray-400 text-sm uppercase tracking-wider">
                          <th className="p-4 font-medium">Product</th>
                          <th className="p-4 font-medium">Price</th>
                          <th className="p-4 font-medium">Category</th>
                          <th className="p-4 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                        {products.map((product) => (
                          <tr key={product.id} className="hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors">
                            <td className="p-4 flex items-center space-x-4">
                              <img src={product.imageUrl} alt={product.title} className="w-12 h-12 rounded-lg object-cover bg-gray-100 dark:bg-slate-700" onError={(e)=>{e.target.src='https://placehold.co/100x100?text=No+Image'}} />
                              <div>
                                <p className="font-medium text-sm line-clamp-1">{product.title}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex items-center">
                                  <a href={product.affiliateLink} target="_blank" rel="noreferrer" className="hover:text-blue-500 flex items-center">Link <ExternalLink size={10} className="ml-1"/></a>
                                </p>
                              </div>
                            </td>
                            <td className="p-4 font-medium">₹{parseFloat(product.price).toLocaleString('en-IN')}</td>
                            <td className="p-4 text-sm text-gray-500 dark:text-gray-400">{product.category}</td>
                            <td className="p-4 text-right space-x-2 whitespace-nowrap">
                              <button onClick={() => editProduct(product)} className="p-2 text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg transition-colors" title="Edit">
                                <Edit size={18} />
                              </button>
                              <button onClick={() => deleteProduct(product.id)} className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors" title="Delete">
                                <Trash2 size={18} />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {products.length === 0 && (
                          <tr>
                            <td colSpan="4" className="p-8 text-center text-gray-500">No products uploaded yet. Use the form above or click "Load Demo Data".</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-800 mt-20 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
            <div className="md:col-span-2">
              <div className="flex items-center mb-4">
                <div className="bg-gradient-to-r from-blue-600 to-purple-600 p-2 rounded-xl text-white mr-3">
                  <ShoppingBag size={20} />
                </div>
                <span className="font-extrabold text-xl tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-purple-600">
                  Shop Hub
                </span>
              </div>
              <p className="text-gray-500 dark:text-gray-400 text-sm max-w-sm mb-6">
                Your ultimate destination for finding the best deals and trending products online. We handpick top-rated items just for you.
              </p>
              
              {/* Newsletter */}
              <div className="flex bg-gray-100 dark:bg-slate-800 rounded-full p-1 max-w-sm border border-gray-200 dark:border-slate-700">
                <input type="email" placeholder="Subscribe to newsletter" className="bg-transparent pl-4 pr-2 py-2 text-sm outline-none flex-grow text-gray-900 dark:text-white"/>
                <button className="bg-blue-600 text-white rounded-full px-4 py-2 text-sm font-medium hover:bg-blue-700 transition-colors">Subscribe</button>
              </div>
            </div>
            
            <div>
              <h4 className="font-bold mb-4">Quick Links</h4>
              <ul className="space-y-2 text-sm text-gray-500 dark:text-gray-400">
                <li><button onClick={() => setCurrentView('home')} className="hover:text-blue-500 transition-colors">Home</button></li>
                <li><button onClick={() => setCurrentView('home')} className="hover:text-blue-500 transition-colors">Trending Deals</button></li>
                <li><button onClick={() => setCurrentView('home')} className="hover:text-blue-500 transition-colors">Categories</button></li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-bold mb-4">Support</h4>
              <ul className="space-y-2 text-sm text-gray-500 dark:text-gray-400">
                <li><a href="#" className="hover:text-blue-500 transition-colors">About Us</a></li>
                <li><a href="#" className="hover:text-blue-500 transition-colors">Contact</a></li>
                <li><button onClick={() => setCurrentView('admin')} className="hover:text-blue-500 transition-colors flex items-center mt-2">Admin Access <Lock size={12} className="ml-1"/></button></li>
              </ul>
            </div>
          </div>
          
          <div className="pt-8 border-t border-gray-200 dark:border-slate-800 text-center text-sm text-gray-500 dark:text-gray-400 flex flex-col sm:flex-row justify-between items-center">
            <p>© {new Date().getFullYear()} Shop Hub. All rights reserved.</p>
            <p className="mt-2 sm:mt-0 text-xs">As an Amazon Associate we earn from qualifying purchases.</p>
          </div>
        </div>
      </footer>

      {/* Global Styles for hide-scrollbar */}
      <style dangerouslySetInnerHTML={{__html: `
        .hide-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .hide-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .animate-fade-in {
          animation: fadeIn 0.4s ease-out forwards;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}} />
    </div>
  );
}