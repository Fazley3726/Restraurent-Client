'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

interface Meal {
  idMeal: string;
  strMeal: string;
  strMealThumb: string;
  strCategory: string;
  strArea: string;
  [key: string]: string | null;
}

interface MealResponse {
  meals: Meal[] | null;
}

interface CartItem {
  meal: Meal;
  quantity: number;
}

// Generate consistent price based on meal ID
const getMealPrice = (mealId: string): number => {
  let hash = 0;
  for (let i = 0; i < mealId.length; i++) {
    hash = ((hash << 5) - hash) + mealId.charCodeAt(i);
    hash = hash & hash;
  }
  // Price between 150 and 800 Taka
  const price = 150 + (Math.abs(hash % 650));
  return price;
};

// Generate promotions based on meal ID
const getPromotions = (mealId: string): string[] => {
  let hash = 0;
  for (let i = 0; i < mealId.length; i++) {
    hash = ((hash << 5) - hash) + mealId.charCodeAt(i);
    hash = hash & hash;
  }
  const promotions: string[] = ['Free Delivery'];
  if (Math.abs(hash % 3) === 0) {
    promotions.unshift('20% off Tk. 50');
  } else if (Math.abs(hash % 3) === 1) {
    promotions.unshift('15% off Tk. 50');
  }
  return promotions;
};

export default function Home() {
  const router = useRouter();
  const [meals, setMeals] = useState<Meal[]>([]);
  const [allMeals, setAllMeals] = useState<Meal[]>([]);
  const [displayedMeals, setDisplayedMeals] = useState<Meal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [displayCount, setDisplayCount] = useState(12);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);
  const [orderQuantity, setOrderQuantity] = useState(1);
  const [modalStep, setModalStep] = useState(1); // 1: quantity selection, 2: confirmation
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCart, setShowCart] = useState(false);
  const [showCartSuccessModal, setShowCartSuccessModal] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [showFavorites, setShowFavorites] = useState(false);

  // Load cart from localStorage on mount and sync
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    const loadCart = () => {
      try {
        const savedCart = localStorage.getItem('cart');
        if (savedCart) {
          const parsedCart = JSON.parse(savedCart);
          setCart(parsedCart);
        }
      } catch (err) {
        console.error('Error loading cart:', err);
      }
    };
    
    loadCart();
    // Sync cart when localStorage changes (from other tabs/pages)
    window.addEventListener('storage', loadCart);
    // Also check periodically for changes
    const interval = setInterval(loadCart, 500);
    
    return () => {
      window.removeEventListener('storage', loadCart);
      clearInterval(interval);
    };
  }, []);

  // Save cart to localStorage whenever it changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('cart', JSON.stringify(cart));
    } catch (err) {
      console.error('Error saving cart:', err);
    }
  }, [cart]);

  // Load favorites from localStorage on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    
    try {
      const savedFavorites = localStorage.getItem('favorites');
      if (savedFavorites) {
        const parsedFavorites = JSON.parse(savedFavorites);
        setFavorites(parsedFavorites);
      }
    } catch (err) {
      console.error('Error loading favorites:', err);
    }
  }, []);

  // Save favorites to localStorage whenever it changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('favorites', JSON.stringify(favorites));
    } catch (err) {
      console.error('Error saving favorites:', err);
    }
  }, [favorites]);

  useEffect(() => {
    const fetchMeals = async () => {
      setLoading(true);
      setError(null);
      
      try {
        const baseUrl = process.env.NEXT_PUBLIC_MEAL_API_URL || 'https://www.themealdb.com/api/json/v1/1';
        // Use fewer categories for faster initial load
        const categories = ['chicken', 'beef', 'seafood', 'pasta'];
        
        // Fetch category lists in parallel for faster loading
        const categoryPromises = categories.map(category =>
          fetch(`${baseUrl}/filter.php?c=${category}`, { cache: 'force-cache' })
            .then(res => res.ok ? res.json() : null)
            .catch(() => null)
        );
        
        const categoryResults = await Promise.all(categoryPromises);
        const mealPromises: Promise<Meal | null>[] = [];
        
        // Collect meal IDs from all categories - take 3 from each for 12 total
        for (const result of categoryResults) {
          if (result?.meals && result.meals.length > 0) {
            // Take first 3 meals from each category for faster loading
            const mealsToFetch = result.meals.slice(0, 3);
            for (const mealItem of mealsToFetch) {
              if (mealPromises.length >= 12) break;
              mealPromises.push(
                fetch(`${baseUrl}/lookup.php?i=${mealItem.idMeal}`)
                  .then(res => res.ok ? res.json() : null)
                  .then(data => data?.meals?.[0] || null)
                  .catch(() => null)
              );
            }
          }
          if (mealPromises.length >= 12) break;
        }
        
        // Fetch all meal details in parallel
        const mealResults = await Promise.all(mealPromises);
        let allMeals = mealResults.filter((meal): meal is Meal => meal !== null);
        
        // If we don't have 12 meals yet, fetch more random meals to make it 12
        if (allMeals.length < 12) {
          const randomPromises = Array.from({ length: 12 - allMeals.length }, () =>
            fetch(`${baseUrl}/random.php`)
              .then(res => res.ok ? res.json() : null)
              .then(data => data?.meals?.[0] || null)
              .catch(() => null)
          );
          
          const randomMeals = await Promise.all(randomPromises);
          const uniqueRandomMeals = randomMeals.filter(
            (meal): meal is Meal => meal !== null && !allMeals.find(m => m.idMeal === meal.idMeal)
          );
          allMeals = [...allMeals, ...uniqueRandomMeals].slice(0, 12);
        } else {
          allMeals = allMeals.slice(0, 12);
        }
        
        // Show exactly 12 meals (or as many as available)
        if (allMeals.length > 0) {
          const mealsToDisplay = allMeals.slice(0, 12);
          setMeals(allMeals);
          setAllMeals(allMeals);
          setDisplayCount(12); // Set display count to 12
          setDisplayedMeals(mealsToDisplay); // Show all 12 meals
          setLoading(false); // Stop loading once we have meals
          console.log('Meals loaded:', mealsToDisplay.length, 'meals displayed');
        } else {
          // If no meals found, still stop loading
          setLoading(false);
          console.log('No meals found');
        }
      } catch (err) {
        console.error('Error fetching meals:', err);
        setError('Failed to load meals. Please check your internet connection.');
        setLoading(false);
      }
    };

    fetchMeals();
  }, []);

  // Search meals from API
  useEffect(() => {
    const searchMeals = async () => {
      if (searchText.trim() === '') {
        // Don't reset on initial load - only when coming back from search
        // Check if we're actually coming back from a search by comparing meal IDs
        if (!loadingMore && allMeals.length > 0 && meals.length > 0) {
          const mealsIds = new Set(meals.map(m => m.idMeal));
          const allMealsIds = new Set(allMeals.map(m => m.idMeal));
          const isDifferent = mealsIds.size !== allMealsIds.size || 
            !Array.from(mealsIds).every(id => allMealsIds.has(id));
          
          if (isDifferent) {
            // We're coming back from search, reset to allMeals
            setMeals(allMeals);
            setDisplayedMeals(allMeals.slice(0, displayCount));
          }
        }
        return;
      }

      setLoading(true);
      try {
        const baseUrl = process.env.NEXT_PUBLIC_MEAL_API_URL || 'https://www.themealdb.com/api/json/v1/1';
        const response = await fetch(`${baseUrl}/search.php?s=${encodeURIComponent(searchText)}`);
        
        if (response.ok) {
          const data: MealResponse = await response.json();
          if (data.meals && data.meals.length > 0) {
            setMeals(data.meals);
            setDisplayedMeals(data.meals.slice(0, 12));
            setDisplayCount(12);
          } else {
            setMeals([]);
            setDisplayedMeals([]);
          }
        }
      } catch (err) {
        console.error('Error searching meals:', err);
        setMeals([]);
        setDisplayedMeals([]);
      } finally {
        setLoading(false);
      }
    };

    const timeoutId = setTimeout(() => {
      searchMeals();
    }, 500); // Debounce search

    return () => clearTimeout(timeoutId);
  }, [searchText, loadingMore]); // Remove allMeals dependency to prevent interference with loadMore

  // Update displayed meals when meals change (only on initial load)
  // This effect should NOT run when loading more meals or during search
  useEffect(() => {
    if (meals.length > 0 && searchText.trim() === '' && !loadingMore && displayedMeals.length === 0) {
      // Only update if displayedMeals is empty (initial load)
      setDisplayedMeals(meals.slice(0, Math.min(displayCount, meals.length)));
    }
  }, [meals.length, searchText, loadingMore]); // Only depend on meals.length, not meals array itself

  // Load more meals function - loads 8 meals at a time with parallel fetching
  const loadMoreMeals = async () => {
    if (searchText.trim() !== '') {
      // If searching, show more from search results (8 at a time)
      const newCount = displayCount + 8;
      setDisplayCount(newCount);
      setDisplayedMeals(meals.slice(0, newCount));
      return;
    }

    // If not searching, fetch more meals from categories (8 at a time) in parallel
    setLoadingMore(true);
    try {
      const baseUrl = process.env.NEXT_PUBLIC_MEAL_API_URL || 'https://www.themealdb.com/api/json/v1/1';
      const categories = ['chicken', 'beef', 'seafood', 'pasta', 'dessert', 'vegetarian', 'breakfast', 'lamb', 'pork', 'side', 'starter', 'vegan'];
      const existingIds = new Set(allMeals.map(m => m.idMeal));
      const newMeals: Meal[] = [];
      
      // Try fetching from categories first
      const categoryPromises = categories.map(category =>
        fetch(`${baseUrl}/filter.php?c=${category}`)
          .then(res => res.ok ? res.json() : null)
          .catch(() => null)
      );
      
      const categoryResults = await Promise.all(categoryPromises);
      const mealPromises: Promise<Meal | null>[] = [];
      
      // Collect unique meal IDs from categories
      for (const result of categoryResults) {
        if (result?.meals && result.meals.length > 0) {
          for (const mealItem of result.meals) {
            if (mealPromises.length >= 12) break; // Fetch more than needed to ensure we get 8 unique
            // Skip if meal already exists
            if (!existingIds.has(mealItem.idMeal)) {
              mealPromises.push(
                fetch(`${baseUrl}/lookup.php?i=${mealItem.idMeal}`)
                  .then(res => res.ok ? res.json() : null)
                  .then(data => {
                    const meal = data?.meals?.[0];
                    return meal && !existingIds.has(meal.idMeal) ? meal : null;
                  })
                  .catch(() => null)
              );
              existingIds.add(mealItem.idMeal);
            }
          }
        }
        if (mealPromises.length >= 12) break;
      }
      
      // Fetch all meal details in parallel
      if (mealPromises.length > 0) {
        const mealResults = await Promise.all(mealPromises);
        const fetchedMeals = mealResults.filter((meal): meal is Meal => meal !== null);
        
        // Add unique meals
        for (const meal of fetchedMeals) {
          if (newMeals.length >= 8) break;
          if (!existingIds.has(meal.idMeal)) {
            newMeals.push(meal);
            existingIds.add(meal.idMeal);
          }
        }
      }
      
      // If we still don't have enough meals, fetch random ones
      if (newMeals.length < 8) {
        const randomPromises = Array.from({ length: 8 - newMeals.length }, () =>
          fetch(`${baseUrl}/random.php`)
            .then(res => res.ok ? res.json() : null)
            .then(data => {
              const meal = data?.meals?.[0];
              return meal && !existingIds.has(meal.idMeal) ? meal : null;
            })
            .catch(() => null)
        );
        
        const randomResults = await Promise.all(randomPromises);
        const randomMeals = randomResults.filter((meal): meal is Meal => meal !== null);
        
        for (const meal of randomMeals) {
          if (newMeals.length >= 8) break;
          if (!existingIds.has(meal.idMeal)) {
            newMeals.push(meal);
            existingIds.add(meal.idMeal);
          }
        }
      }
      
      // Update states with new meals
      if (newMeals.length > 0) {
        const updatedAllMeals = [...allMeals, ...newMeals];
        const newDisplayCount = displayCount + newMeals.length;
        
        setAllMeals(updatedAllMeals);
        setMeals(updatedAllMeals);
        setDisplayCount(newDisplayCount);
        setDisplayedMeals(prev => {
          const currentIds = new Set(prev.map(m => m.idMeal));
          const uniqueNewMeals = newMeals.filter(m => !currentIds.has(m.idMeal));
          return [...prev, ...uniqueNewMeals];
        });
      } else {
        // If no new meals found, try to show more from existing if available
        if (allMeals.length > displayCount) {
          const newDisplayCount = Math.min(displayCount + 8, allMeals.length);
          setDisplayCount(newDisplayCount);
          setDisplayedMeals(prev => {
            const additionalMeals = allMeals.slice(displayCount, newDisplayCount);
            const currentIds = new Set(prev.map(m => m.idMeal));
            const uniqueNew = additionalMeals.filter(m => !currentIds.has(m.idMeal));
            return [...prev, ...uniqueNew];
          });
        }
      }
    } catch (err) {
      console.error('Error loading more meals:', err);
      // Fallback: try to show more from existing meals
      if (allMeals.length > displayCount) {
        const newDisplayCount = Math.min(displayCount + 8, allMeals.length);
        setDisplayCount(newDisplayCount);
        setDisplayedMeals(prev => {
          const additionalMeals = allMeals.slice(displayCount, newDisplayCount);
          const currentIds = new Set(prev.map(m => m.idMeal));
          const uniqueNew = additionalMeals.filter(m => !currentIds.has(m.idMeal));
          return [...prev, ...uniqueNew];
        });
      }
    } finally {
      setLoadingMore(false);
    }
  };

  // Calculate delivery charge (5% of total, minimum 30, maximum 100)
  const calculateDeliveryCharge = (total: number): number => {
    const charge = total * 0.05;
    if (charge < 30) return 30;
    if (charge > 100) return 100;
    return Math.round(charge);
  };

  const handleOrderNow = (meal: Meal) => {
    setSelectedMeal(meal);
    setOrderQuantity(1);
    setModalStep(1);
    setShowSuccessModal(true);
  };

  const handleConfirmOrder = () => {
    setModalStep(2);
  };

  // Cart functions
  const addToCart = (meal: Meal, quantity: number = 1) => {
    setCart(prev => {
      const existingItem = prev.find(item => item.meal.idMeal === meal.idMeal);
      if (existingItem) {
        return prev.map(item =>
          item.meal.idMeal === meal.idMeal
            ? { ...item, quantity: item.quantity + quantity }
            : item
        );
      } else {
        return [...prev, { meal, quantity }];
      }
    });
  };

  const removeFromCart = (mealId: string) => {
    setCart(prev => prev.filter(item => item.meal.idMeal !== mealId));
  };

  const updateCartQuantity = (mealId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeFromCart(mealId);
      return;
    }
    setCart(prev =>
      prev.map(item =>
        item.meal.idMeal === mealId
          ? { ...item, quantity: newQuantity }
          : item
      )
    );
  };

  const getTotalCartItems = (): number => {
    return cart.reduce((total, item) => total + item.quantity, 0);
  };

  const getCartTotal = (): number => {
    return cart.reduce((total, item) => total + (getMealPrice(item.meal.idMeal) * item.quantity), 0);
  };

  // Toggle favorite
  const toggleFavorite = (mealId: string) => {
    setFavorites(prev => {
      if (prev.includes(mealId)) {
        return prev.filter(id => id !== mealId);
      } else {
        return [...prev, mealId];
      }
    });
  };

  const isFavorite = (mealId: string): boolean => {
    return favorites.includes(mealId);
  };

  const getFavoriteMeals = (): Meal[] => {
    return allMeals.filter(meal => favorites.includes(meal.idMeal));
  };

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      
      if (showFavorites) {
        if (!target.closest('.favorites-dropdown-container')) {
          setShowFavorites(false);
        }
      }
      
      if (showCart) {
        if (!target.closest('.cart-dropdown-container')) {
          setShowCart(false);
        }
      }
    };

    if (showFavorites || showCart) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [showFavorites, showCart]);

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Navbar */}
      <nav className="bg-gray-50 border-b border-gray-200 shadow-sm sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-gray-900">Food Delivery</h1>
            </div>
            
            {/* Right side buttons */}
            <div className="flex items-center gap-3">
              {/* My Favourite Button */}
              <div className="relative favorites-dropdown-container">
                <button
                  onClick={() => setShowFavorites(!showFavorites)}
                  className="relative p-2.5 bg-[#1570ef] text-white rounded-full border-2 border-[#1570ef] hover:bg-[#0f5bc7] hover:border-[#0f5bc7] transition-all flex items-center justify-center overflow-visible group"
                  aria-label="My Favourite"
                >
                  {favorites.length > 0 && (
                    <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full min-w-[1.5rem] h-6 flex items-center justify-center px-1.5 z-50 shadow-lg border-2 border-white">
                      {favorites.length}
                    </span>
                  )}
                  <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                </button>

                {/* Favorites Dropdown */}
                {showFavorites && (
                  <div 
                    className="absolute right-0 mt-2 w-96 bg-white rounded-lg shadow-xl border border-gray-200 z-50 max-h-[600px] overflow-hidden flex flex-col"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="p-4 border-b border-gray-200 bg-gray-50">
                      <h3 className="font-bold text-gray-900">My Favourites ({favorites.length} {favorites.length === 1 ? 'item' : 'items'})</h3>
                    </div>
                    <div className="overflow-y-auto flex-1">
                      {favorites.length === 0 ? (
                        <div className="p-8 text-center text-gray-500">
                          <svg className="w-12 h-12 mx-auto mb-2 text-gray-400" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                          </svg>
                          <p>No favorites yet</p>
                        </div>
                      ) : (
                        <div className="p-2">
                          {getFavoriteMeals().map((meal) => (
                            <div key={meal.idMeal} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg mb-2 hover:bg-gray-100 transition-colors cursor-pointer" onClick={() => router.push(`/food/${meal.idMeal}`)}>
                              <img
                                src={meal.strMealThumb || 'https://via.placeholder.com/60x60'}
                                alt={meal.strMeal}
                                className="w-16 h-16 rounded-lg object-cover"
                              />
                              <div className="flex-1 min-w-0">
                                <h4 className="text-sm font-semibold text-gray-900 truncate">{meal.strMeal}</h4>
                                <p className="text-xs text-gray-600">{meal.strCategory}</p>
                                <p className="text-sm font-bold text-sky-600 mt-1">
                                  Tk. {getMealPrice(meal.idMeal)}
                                </p>
                              </div>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFavorite(meal.idMeal);
                                }}
                                className="p-2 text-sky-500 hover:bg-sky-50 rounded-lg transition-colors"
                              >
                                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                                  <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                                </svg>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Cart Button */}
              <div className="relative cart-dropdown-container">
              <button
                onClick={() => setShowCart(!showCart)}
                className="relative p-2.5 bg-[#1570ef] text-white rounded-full border-2 border-[#1570ef] hover:bg-[#0f5bc7] hover:border-[#0f5bc7] transition-all flex items-center justify-center overflow-visible group"
                aria-label="Cart"
              >
                {getTotalCartItems() > 0 && (
                  <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full min-w-[1.5rem] h-6 flex items-center justify-center px-1.5 z-50 shadow-lg border-2 border-white">
                    {getTotalCartItems()}
                  </span>
                )}
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </button>

              {/* Cart Dropdown */}
              {showCart && (
                <div 
                  className="absolute right-0 mt-2 w-96 bg-white rounded-lg shadow-xl border border-gray-200 z-50 max-h-[600px] overflow-hidden flex flex-col"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="p-4 border-b border-gray-200 bg-gray-50">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-gray-900">Cart ({getTotalCartItems()} {getTotalCartItems() === 1 ? 'item' : 'items'})</h3>
                      {cart.length > 0 && (
                        <span className="text-sm font-semibold text-sky-600">Total: Tk. {getCartTotal()}</span>
                      )}
                    </div>
                  </div>
                  <div className="overflow-y-auto flex-1">
                    {cart.length === 0 ? (
                      <div className="p-8 text-center text-gray-500">
                        <svg className="w-12 h-12 mx-auto mb-2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                        </svg>
                        <p>Your cart is empty</p>
                      </div>
                    ) : (
                      <div className="p-2">
                        {cart.map((item) => (
                          <div key={item.meal.idMeal} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg mb-2 hover:bg-gray-100 transition-colors">
                            <img
                              src={item.meal.strMealThumb || 'https://via.placeholder.com/60x60'}
                              alt={item.meal.strMeal}
                              className="w-16 h-16 rounded-lg object-cover"
                            />
                            <div className="flex-1 min-w-0">
                              <h4 className="text-sm font-semibold text-gray-900 truncate">{item.meal.strMeal}</h4>
                              <p className="text-xs text-gray-600">{item.meal.strCategory}</p>
                              <p className="text-sm font-bold text-sky-600 mt-1">
                                Tk. {getMealPrice(item.meal.idMeal)} × {item.quantity} = Tk. {getMealPrice(item.meal.idMeal) * item.quantity}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-2">
                              {/* Quantity Controls */}
                              <div className="flex items-center gap-1 bg-white rounded-lg border border-gray-200">
                                <button
                                  onClick={() => updateCartQuantity(item.meal.idMeal, item.quantity - 1)}
                                  className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-l-lg transition-colors"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                                  </svg>
                                </button>
                                <span className="px-2 py-1 text-sm font-semibold text-gray-900 min-w-[2rem] text-center">{item.quantity}</span>
                                <button
                                  onClick={() => updateCartQuantity(item.meal.idMeal, item.quantity + 1)}
                                  className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-r-lg transition-colors"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                  </svg>
                                </button>
                              </div>
                              {/* Remove Button */}
                              <button
                                onClick={() => removeFromCart(item.meal.idMeal)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Cart Footer */}
                  {cart.length > 0 && (
                    <div className="p-4 border-t border-gray-200 bg-gray-50">
                      <div className="flex justify-between items-center mb-3">
                        <span className="text-sm text-gray-600">Subtotal:</span>
                        <span className="font-semibold text-gray-900">Tk. {getCartTotal()}</span>
                      </div>
                      <div className="flex justify-between items-center mb-3">
                        <span className="text-sm text-gray-600">Delivery:</span>
                        <span className="font-semibold text-gray-900">Tk. {calculateDeliveryCharge(getCartTotal())}</span>
                      </div>
                      <div className="flex justify-between items-center mb-4 border-t border-gray-200 pt-3">
                        <span className="font-bold text-gray-900">Total:</span>
                        <span className="text-xl font-bold text-sky-600">Tk. {getCartTotal() + calculateDeliveryCharge(getCartTotal())}</span>
                      </div>
                      <button
                        onClick={() => {
                          setShowCart(false);
                          setShowCartSuccessModal(true);
                        }}
                        className="relative w-full px-6 py-3 bg-gradient-to-r from-[#1570ef] via-[#1570ef] to-[#0f5bc7] text-white rounded-full border-2 border-[#1570ef] hover:from-[#0f5bc7] hover:via-[#0f5bc7] hover:to-[#0d4fa8] transition-all font-semibold flex items-center justify-center overflow-hidden group shadow-lg hover:shadow-xl hover:shadow-[#1570ef]/50 transform hover:scale-105"
                      >
                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity animate-shine"></div>
                        <span className="relative z-10 uppercase flex items-center drop-shadow-sm">Checkout</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              </div>
            </div>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="bg-[#d9e9fe]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {/* Main Title Section */}
          <div className="mb-6 relative">
            <div className="flex items-start justify-between gap-4">
              <h1 className="text-4xl md:text-5xl font-bold text-black flex-1">
                Food Delivery from Dhaka's Best Restaurants
              </h1>
              {/* Foodpanda Mascot Placeholder */}
              <div className="hidden md:flex items-center gap-2 flex-shrink-0">
                <div className="relative">
                  <div className="w-32 h-32 bg-gradient-to-br from-sky-100 to-sky-200 rounded-full flex items-center justify-center shadow-lg border-4 border-white">
                    {/* <span className="text-7xl">🐼</span> */}
                  </div>
                  {/* Sparkling stars */}
                  <div className="absolute -top-1 -left-1 text-yellow-400 text-2xl animate-pulse">✨</div>
                  <div className="absolute -top-0 -right-2 text-yellow-400 text-xl animate-pulse" style={{ animationDelay: '0.5s' }}>⭐</div>
                  <div className="absolute -bottom-1 left-2 text-yellow-400 text-lg animate-pulse" style={{ animationDelay: '1s' }}>✨</div>
                </div>
                {/* Sesame seed bun */}
                <div className="w-16 h-16 bg-amber-200 rounded-full shadow-md border-2 border-amber-300"></div>
              </div>
            </div>
          </div>

          {/* Search Box */}
          <div className="mb-6">
            <div className="relative max-w-md">
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search for food..."
                className="w-full px-4 py-3 pl-10 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-sky-500 bg-white text-gray-900 placeholder:text-gray-400 shadow-sm transition-all"
              />
              <svg
                className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Foods Section */}
        <div className="mb-8">

          <div className="mb-6">
            <div className="flex items-center gap-3 mb-2">
              <div className="flex items-center gap-2">
                <div className="w-1 h-8 bg-gradient-to-b from-sky-500 to-sky-600 rounded-full"></div>
                <h2 className="text-2xl md:text-3xl font-bold text-black">
                  Food Near You
                </h2>
                <div className="w-1 h-8 bg-gradient-to-b from-sky-500 to-sky-600 rounded-full"></div>
              </div>
              <div className="flex-1 h-px bg-gradient-to-r from-sky-200 via-sky-300 to-transparent"></div>
              <div className="flex items-center gap-1">
                <svg className="w-6 h-6 text-sky-500" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                </svg>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-12 h-0.5 bg-sky-400 rounded-full"></div>
              <p className="text-sm text-gray-500">Discover delicious meals from top restaurants</p>
              <div className="flex-1 h-0.5 bg-sky-400 rounded-full"></div>
            </div>
          </div>

          {/* Loading State - Optimized Skeleton */}
            {loading && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => (
                <div key={i} className="bg-white rounded-lg overflow-hidden shadow-md border border-gray-200 animate-pulse">
                  <div className="w-full h-48 bg-gradient-to-br from-gray-200 to-gray-300"></div>
                  <div className="p-4">
                    <div className="h-5 bg-gray-200 rounded mb-2 w-3/4"></div>
                    <div className="h-4 bg-gray-200 rounded mb-3 w-1/2"></div>
                    <div className="h-5 bg-gray-200 rounded mb-4 w-1/3"></div>
                    <div className="flex gap-2 justify-end">
                      <div className="h-9 bg-gray-200 rounded w-24"></div>
                      <div className="h-9 bg-gray-200 rounded w-24"></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Food Grid */}
          {!loading && !error && (
            <>
              {displayedMeals.length === 0 && searchText.trim() !== '' ? (
                <div className="text-center py-12">
                  <p className="text-gray-600 text-lg">No food found matching "{searchText}"</p>
                </div>
              ) : displayedMeals.length === 0 && searchText.trim() === '' ? (
                <div className="text-center py-12">
                  <p className="text-gray-600 text-lg">No meals available at the moment. Please try again later.</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {displayedMeals.map((meal) => {
                    const price = getMealPrice(meal.idMeal);
                
                return (
                  <div
                    key={meal.idMeal}
                        className="bg-white rounded-lg overflow-hidden shadow-md hover:shadow-xl hover:scale-105 hover:border-sky-500 transition-all duration-300 cursor-pointer border border-gray-200 flex flex-col"
                        onClick={() => router.push(`/food/${meal.idMeal}`)}
                      >
                        {/* Food Image */}
                        <div className="relative w-full h-48 overflow-hidden bg-gray-100">
                            <img
                            src={meal.strMealThumb || 'https://via.placeholder.com/400x300'}
                              alt={meal.strMeal}
                              className="w-full h-full object-cover transition-opacity duration-300"
                              loading="lazy"
                              decoding="async"
                              fetchPriority="low"
                            />
                            {/* Favorite Icon */}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFavorite(meal.idMeal);
                              }}
                              className="absolute top-2 right-2 p-2 bg-white/90 backdrop-blur-sm rounded-full shadow-lg hover:bg-white transition-all z-10"
                            >
                              <svg 
                                className={`w-5 h-5 transition-colors ${isFavorite(meal.idMeal) ? 'text-sky-500 fill-sky-500' : 'text-gray-400'}`}
                                fill={isFavorite(meal.idMeal) ? 'currentColor' : 'none'}
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                              </svg>
                            </button>
                        </div>

                        {/* Food Info */}
                        <div className="p-4 flex flex-col flex-1">
                          <h3 className="text-lg font-bold text-black mb-1 line-clamp-2 min-h-[3.5rem]">
                            {meal.strMeal}
                          </h3>
                          <p className="text-sm text-gray-600 mb-2">{meal.strCategory || 'Food'}</p>
                          <div className="mb-4">
                            <span className="text-lg font-bold text-sky-600">
                              Tk. {price}
                            </span>
                          </div>
                          
                          {/* Buttons */}
                          <div className="flex justify-between gap-2 mt-auto w-full" onClick={(e) => e.stopPropagation()}>
                            <button 
                              onClick={() => {
                                addToCart(meal, 1);
                                setShowCart(true);
                              }}
                              className="relative px-3 py-1.5 bg-gradient-to-r from-green-500 via-green-500 to-green-600 text-white rounded-full border border-green-500 hover:from-green-600 hover:via-green-600 hover:to-green-700 transition-all font-semibold flex items-center justify-center overflow-hidden group shadow-lg hover:shadow-xl hover:shadow-green-500/50 flex-shrink-0 transform hover:scale-105"
                            >
                              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity animate-shine"></div>
                              <span className="relative z-10 uppercase text-[9px] font-bold whitespace-nowrap leading-tight flex items-center drop-shadow-sm">Add to Cart</span>
                            </button>
                            <button 
                              onClick={() => handleOrderNow(meal)}
                              className="relative px-3 py-1.5 bg-gradient-to-r from-[#1570ef] via-[#1570ef] to-[#0f5bc7] text-white rounded-full border border-[#1570ef] hover:from-[#0f5bc7] hover:via-[#0f5bc7] hover:to-[#0d4fa8] transition-all font-semibold flex items-center justify-center overflow-hidden group shadow-lg hover:shadow-xl hover:shadow-[#1570ef]/50 flex-shrink-0 transform hover:scale-105"
                            >
                              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity animate-shine"></div>
                              <span className="relative z-10 uppercase text-[9px] font-bold whitespace-nowrap leading-tight flex items-center drop-shadow-sm">Order Now</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  </div>
                  
                  {/* Load More Button */}
                  {displayedMeals.length > 0 && searchText.trim() === '' && (
                    <div className="mt-8 text-center">
                      <button
                        onClick={loadMoreMeals}
                        disabled={loadingMore}
                        className="relative px-8 py-3 bg-[#1570ef] text-white rounded-full border-2 border-[#1570ef] hover:bg-[#0f5bc7] hover:border-[#0f5bc7] transition-all font-semibold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center overflow-hidden group mx-auto"
                      >
                        {loadingMore ? (
                          <>
                            <svg className="animate-spin h-5 w-5 mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span className="relative z-10 uppercase">Loading...</span>
                          </>
                        ) : (
                          <>
                            <span className="relative z-10 uppercase">Load More Foods</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                  
                  {/* Load More Button for Search Results */}
                  {displayedMeals.length > 0 && searchText.trim() !== '' && meals.length > displayedMeals.length && (
                    <div className="mt-8 text-center">
                      <button
                        onClick={loadMoreMeals}
                        disabled={loadingMore}
                        className="relative px-8 py-3 bg-[#1570ef] text-white rounded-full border-2 border-[#1570ef] hover:bg-[#0f5bc7] hover:border-[#0f5bc7] transition-all font-semibold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center overflow-hidden group mx-auto"
                      >
                        {loadingMore ? (
                          <>
                            <svg className="animate-spin h-5 w-5 mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span className="relative z-10 uppercase">Loading...</span>
                          </>
                        ) : (
                          <>
                            <span className="relative z-10 uppercase">Load More Foods</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Order Modal - 2 Steps */}
      {showSuccessModal && selectedMeal && (
        <div 
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => {
            setShowSuccessModal(false);
            setModalStep(1);
          }}
        >
          <div 
            className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 transform transition-all"
            onClick={(e) => e.stopPropagation()}
          >
            {modalStep === 1 ? (
              /* Step 1: Quantity Selection */
              <>
                <h2 className="text-2xl font-bold text-gray-900 text-center mb-6">Select Quantity</h2>
                
                {/* Food Info */}
                <div className="flex items-center gap-3 mb-6 p-4 bg-gray-50 rounded-lg">
                  <img
                    src={selectedMeal.strMealThumb || 'https://via.placeholder.com/80x80'}
                    alt={selectedMeal.strMeal}
                    className="w-20 h-20 rounded-lg object-cover"
                  />
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900">{selectedMeal.strMeal}</h3>
                    <p className="text-sm text-gray-600">{selectedMeal.strCategory || 'Food'}</p>
                    <p className="text-lg font-bold text-sky-600 mt-1">Tk. {getMealPrice(selectedMeal.idMeal)}</p>
                  </div>
                </div>

                {/* Quantity Selector */}
                <div className="mb-6">
                  <label className="block text-sm font-semibold text-gray-700 mb-3 text-center">Quantity</label>
                  <div className="flex items-center justify-center gap-4">
                    <button
                      onClick={() => setOrderQuantity(Math.max(1, orderQuantity - 1))}
                      className="w-12 h-12 flex items-center justify-center bg-gray-200 hover:bg-gray-300 rounded-lg transition-colors font-bold text-gray-700 text-xl"
                    >
                      −
                    </button>
                    <div className="w-20 text-center">
                      <span className="text-3xl font-bold text-gray-900">{orderQuantity}</span>
                    </div>
                    <button
                      onClick={() => setOrderQuantity(orderQuantity + 1)}
                      className="w-12 h-12 flex items-center justify-center bg-gray-200 hover:bg-gray-300 rounded-lg transition-colors font-bold text-gray-700 text-xl"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Price Breakdown */}
                <div className="mb-6 p-4 bg-gray-50 rounded-lg space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Subtotal:</span>
                    <span className="font-medium text-gray-900">Tk. {getMealPrice(selectedMeal.idMeal) * orderQuantity}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Delivery Charge:</span>
                    <span className="font-medium text-gray-900">Tk. {calculateDeliveryCharge(getMealPrice(selectedMeal.idMeal) * orderQuantity)}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold border-t border-gray-300 pt-2 mt-2">
                    <span className="text-gray-900">Grand Total:</span>
                    <span className="text-sky-600">Tk. {(getMealPrice(selectedMeal.idMeal) * orderQuantity) + calculateDeliveryCharge(getMealPrice(selectedMeal.idMeal) * orderQuantity)}</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setShowSuccessModal(false);
                      setModalStep(1);
                    }}
                    className="relative flex-1 px-4 py-2 bg-gradient-to-r from-gray-200 via-gray-200 to-gray-300 text-gray-700 rounded-full border border-gray-200 hover:from-gray-300 hover:via-gray-300 hover:to-gray-400 transition-all font-medium flex items-center justify-center overflow-hidden group shadow-md hover:shadow-lg transform hover:scale-105"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity animate-shine"></div>
                    <span className="relative z-10 uppercase text-xs flex items-center drop-shadow-sm">Cancel</span>
                  </button>
                  <button
                    onClick={handleConfirmOrder}
                    className="relative flex-1 px-4 py-2 bg-gradient-to-r from-[#1570ef] via-[#1570ef] to-[#0f5bc7] text-white rounded-full border border-[#1570ef] hover:from-[#0f5bc7] hover:via-[#0f5bc7] hover:to-[#0d4fa8] transition-all font-medium flex items-center justify-center overflow-hidden group shadow-lg hover:shadow-xl hover:shadow-[#1570ef]/50 transform hover:scale-105"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity animate-shine"></div>
                    <span className="relative z-10 uppercase text-xs flex items-center drop-shadow-sm">Confirm Order</span>
                  </button>
                </div>
              </>
            ) : (
              /* Step 2: Order Confirmation */
              <>
                {/* Success Icon */}
                <div className="flex justify-center mb-4">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                    <svg className="w-10 h-10 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                </div>

                {/* Success Message */}
                <h2 className="text-2xl font-bold text-gray-900 text-center mb-2">Order Successful!</h2>
                <p className="text-gray-600 text-center mb-6">Your order has been placed successfully.</p>

                {/* Order Summary */}
                <div className="bg-gray-50 rounded-lg p-4 mb-4">
                  <div className="flex items-center gap-3 mb-3">
                    <img
                      src={selectedMeal.strMealThumb || 'https://via.placeholder.com/80x80'}
                      alt={selectedMeal.strMeal}
                      className="w-16 h-16 rounded-lg object-cover"
                    />
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-900">{selectedMeal.strMeal}</h3>
                      <p className="text-sm text-gray-600">{selectedMeal.strCategory || 'Food'}</p>
                      <p className="text-sm text-gray-500">Quantity: {orderQuantity}</p>
                    </div>
                  </div>

                  {/* Price Summary */}
                  <div className="border-t border-gray-200 pt-3 space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Subtotal:</span>
                      <span className="font-medium text-gray-900">Tk. {getMealPrice(selectedMeal.idMeal) * orderQuantity}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Delivery Charge:</span>
                      <span className="font-medium text-gray-900">Tk. {calculateDeliveryCharge(getMealPrice(selectedMeal.idMeal) * orderQuantity)}</span>
                    </div>
                    <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2">
                      <span className="text-gray-900">Grand Total:</span>
                      <span className="text-sky-600">Tk. {(getMealPrice(selectedMeal.idMeal) * orderQuantity) + calculateDeliveryCharge(getMealPrice(selectedMeal.idMeal) * orderQuantity)}</span>
                    </div>
                  </div>
                </div>

                {/* Close Button */}
                <button
                  onClick={() => {
                    setShowSuccessModal(false);
                    setModalStep(1);
                  }}
                  className="relative w-full px-4 py-2 bg-gradient-to-r from-[#1570ef] via-[#1570ef] to-[#0f5bc7] text-white rounded-full border border-[#1570ef] hover:from-[#0f5bc7] hover:via-[#0f5bc7] hover:to-[#0d4fa8] transition-all font-medium flex items-center justify-center overflow-hidden group shadow-lg hover:shadow-xl hover:shadow-[#1570ef]/50 transform hover:scale-105"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity animate-shine"></div>
                  <span className="relative z-10 uppercase text-xs">Close</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Cart Checkout Success Modal */}
      {showCartSuccessModal && (
        <div 
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onClick={() => setShowCartSuccessModal(false)}
        >
          <div 
            className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 transform transition-all max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Success Icon */}
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center">
                <svg className="w-10 h-10 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
            </div>

            {/* Success Message */}
            <h2 className="text-2xl font-bold text-gray-900 text-center mb-2">Order Successful!</h2>
            <p className="text-gray-600 text-center mb-6">Your order has been placed successfully.</p>

            {/* Order Details */}
            <div className="bg-gray-50 rounded-lg p-4 mb-4">
              <h3 className="font-bold text-gray-900 mb-3 text-lg">Order Items ({getTotalCartItems()} {getTotalCartItems() === 1 ? 'item' : 'items'})</h3>
              <div className="space-y-3 mb-4 max-h-64 overflow-y-auto">
                {cart.map((item) => (
                  <div key={item.meal.idMeal} className="flex items-center gap-3 p-2 bg-white rounded border border-gray-200">
                    <img
                      src={item.meal.strMealThumb || 'https://via.placeholder.com/60x60'}
                      alt={item.meal.strMeal}
                      className="w-12 h-12 rounded-lg object-cover"
                    />
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-semibold text-gray-900 truncate">{item.meal.strMeal}</h4>
                      <p className="text-xs text-gray-600">{item.meal.strCategory}</p>
                      <p className="text-xs text-gray-500 mt-1">Qty: {item.quantity}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-bold text-green-600">
                        Tk. {getMealPrice(item.meal.idMeal)} × {item.quantity}
                      </span>
                      <p className="text-xs text-gray-600">
                        = Tk. {(getMealPrice(item.meal.idMeal) * item.quantity)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Price Breakdown */}
              <div className="border-t border-gray-200 pt-3 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Subtotal ({getTotalCartItems()} {getTotalCartItems() === 1 ? 'item' : 'items'}):</span>
                  <span className="font-medium text-gray-900">Tk. {getCartTotal()}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Delivery Charge:</span>
                  <span className="font-medium text-gray-900">Tk. {calculateDeliveryCharge(getCartTotal())}</span>
                </div>
                <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2">
                  <span className="text-gray-900">Grand Total:</span>
                  <span className="text-sky-600">Tk. {getCartTotal() + calculateDeliveryCharge(getCartTotal())}</span>
                </div>
              </div>
            </div>

            {/* Close Button */}
            <button
              onClick={() => {
                setShowCartSuccessModal(false);
                setCart([]);
                if (typeof window !== 'undefined') {
                  try {
                    localStorage.setItem('cart', JSON.stringify([]));
                  } catch (err) {
                    console.error('Error clearing cart:', err);
                  }
                }
              }}
              className="relative w-full px-4 py-2 bg-gradient-to-r from-sky-500 via-sky-500 to-sky-600 text-white rounded-full border border-sky-500 hover:from-sky-600 hover:via-sky-600 hover:to-sky-700 transition-all font-medium flex items-center justify-center overflow-hidden group shadow-lg hover:shadow-xl hover:shadow-sky-500/50 transform hover:scale-105"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity animate-shine"></div>
              <span className="relative z-10 uppercase text-xs">Close</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
