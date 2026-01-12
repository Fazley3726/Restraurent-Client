'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

interface Meal {
  idMeal: string;
  strMeal: string;
  strMealThumb: string;
  strCategory: string;
  strArea: string;
  strInstructions: string;
  strTags: string | null;
  strYoutube: string | null;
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
  const price = 150 + (Math.abs(hash % 650));
  return price;
};

// Get ingredients from meal data
const getIngredients = (meal: Meal) => {
  const ingredients: { ingredient: string; measure: string }[] = [];
  for (let i = 1; i <= 20; i++) {
    const ingredient = meal[`strIngredient${i}`];
    const measure = meal[`strMeasure${i}`];
    if (ingredient && ingredient.trim()) {
      ingredients.push({
        ingredient: ingredient.trim(),
        measure: measure?.trim() || '',
      });
    }
  }
  return ingredients;
};

export default function FoodDetails() {
  const params = useParams();
  const router = useRouter();
  const mealId = params.id as string;
  const [meal, setMeal] = useState<Meal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [modalStep, setModalStep] = useState(1); // 1: quantity selection, 2: confirmation
  const [cart, setCart] = useState<CartItem[]>([]);
  const [showCart, setShowCart] = useState(false);
  const [showCartSuccessModal, setShowCartSuccessModal] = useState(false);

  useEffect(() => {
    const fetchMealDetails = async () => {
      setLoading(true);
      setError(null);
      
      try {
        const baseUrl = process.env.NEXT_PUBLIC_MEAL_API_URL || 'https://www.themealdb.com/api/json/v1/1';
        const response = await fetch(`${baseUrl}/lookup.php?i=${mealId}`);
        
        if (response.ok) {
          const data: MealResponse = await response.json();
          if (data.meals && data.meals.length > 0) {
            setMeal(data.meals[0]);
          } else {
            setError('Food not found');
          }
        } else {
          setError('Failed to load food details');
        }
      } catch (err) {
        console.error('Error fetching meal details:', err);
        setError('Failed to load food details. Please check your internet connection.');
      } finally {
        setLoading(false);
      }
    };

    if (mealId) {
      fetchMealDetails();
    }
  }, [mealId]);

  // Load cart from localStorage on mount
  useEffect(() => {
    const loadCart = () => {
      const savedCart = localStorage.getItem('cart');
      if (savedCart) {
        try {
          setCart(JSON.parse(savedCart));
        } catch (err) {
          console.error('Error loading cart:', err);
        }
      }
    };
    
    loadCart();
    const interval = setInterval(loadCart, 500);
    
    return () => clearInterval(interval);
  }, []);

  // Cart functions
  const addToCart = (meal: Meal, qty: number) => {
    const savedCart = localStorage.getItem('cart');
    const currentCart = savedCart ? JSON.parse(savedCart) : [];
    const existingItem = currentCart.find((item: CartItem) => item.meal.idMeal === meal.idMeal);
    
    if (existingItem) {
      existingItem.quantity += qty;
    } else {
      currentCart.push({ meal, quantity: qty });
    }
    
    localStorage.setItem('cart', JSON.stringify(currentCart));
    setCart(currentCart);
    setShowCart(true);
  };

  const removeFromCart = (mealId: string) => {
    const savedCart = localStorage.getItem('cart');
    const currentCart = savedCart ? JSON.parse(savedCart) : [];
    const updatedCart = currentCart.filter((item: CartItem) => item.meal.idMeal !== mealId);
    localStorage.setItem('cart', JSON.stringify(updatedCart));
    setCart(updatedCart);
  };

  const updateCartQuantity = (mealId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeFromCart(mealId);
      return;
    }
    const savedCart = localStorage.getItem('cart');
    const currentCart = savedCart ? JSON.parse(savedCart) : [];
    const updatedCart = currentCart.map((item: CartItem) =>
      item.meal.idMeal === mealId ? { ...item, quantity: newQuantity } : item
    );
    localStorage.setItem('cart', JSON.stringify(updatedCart));
    setCart(updatedCart);
  };

  const getTotalCartItems = (): number => {
    return cart.reduce((total, item) => total + item.quantity, 0);
  };

  const getCartTotal = (): number => {
    return cart.reduce((total, item) => total + (getMealPrice(item.meal.idMeal) * item.quantity), 0);
  };

  // Calculate delivery charge (5% of total, minimum 30, maximum 100)
  const calculateDeliveryChargeForCart = (total: number): number => {
    const charge = total * 0.05;
    if (charge < 30) return 30;
    if (charge > 100) return 100;
    return Math.round(charge);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-500 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading food details...</p>
        </div>
      </div>
    );
  }

  if (error || !meal) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 text-lg mb-4">{error || 'Food not found'}</p>
          <button
            onClick={() => router.push('/')}
            className="px-6 py-2 bg-sky-500 text-white rounded-lg hover:bg-sky-600 transition-colors"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const ingredients = getIngredients(meal);
  const price = getMealPrice(meal.idMeal);
  const instructions = meal.strInstructions ? meal.strInstructions.split('\n').filter(line => line.trim()) : [];

  // Calculate delivery charge (5% of total, minimum 30, maximum 100)
  const calculateDeliveryCharge = (total: number): number => {
    const charge = total * 0.05;
    if (charge < 30) return 30;
    if (charge > 100) return 100;
    return Math.round(charge);
  };

  const subtotal = price * quantity;
  const deliveryCharge = calculateDeliveryCharge(subtotal);
  const grandTotal = subtotal + deliveryCharge;

  const handleOrderNow = () => {
    setModalStep(1);
    setShowSuccessModal(true);
  };

  const handleConfirmOrder = () => {
    setModalStep(2);
  };

  return (
    <div className="min-h-screen bg-white">
      {/* Navbar */}
      <nav className="bg-white border-b border-gray-200 shadow-sm sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <button
              onClick={() => router.push('/')}
              className="relative px-6 py-2.5 bg-gray-200 text-gray-700 rounded-full border border-gray-200 hover:bg-gray-300 hover:border-gray-300 transition-all font-semibold flex items-center justify-center overflow-hidden group"
            >
              <span className="relative z-10 uppercase pr-10">Back</span>
              <div className="absolute right-0 top-0 bottom-0 w-10 h-10 bg-white rounded-full flex items-center justify-center group-hover:scale-110 transition-transform">
                <svg className="w-5 h-5 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
              </div>
            </button>
            
            {/* Cart Button */}
            <div className="relative">
              <button
                onClick={() => setShowCart(!showCart)}
                className="relative flex items-center gap-2 px-4 py-2 bg-sky-500 text-white rounded-lg hover:bg-sky-600 transition-colors font-semibold"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                <span>Cart</span>
                {getTotalCartItems() > 0 && (
                  <span className="absolute -top-2 -right-2 bg-red-500 text-white text-xs font-bold rounded-full min-w-[1.25rem] h-5 flex items-center justify-center px-1">
                    {getTotalCartItems()}
                  </span>
                )}
              </button>

              {/* Cart Dropdown */}
              {showCart && (
                <div className="absolute right-0 mt-2 w-96 bg-white rounded-lg shadow-xl border border-gray-200 z-50 max-h-[600px] overflow-hidden flex flex-col">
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
                        <span className="font-semibold text-gray-900">Tk. {calculateDeliveryChargeForCart(getCartTotal())}</span>
                      </div>
                      <div className="flex justify-between items-center mb-4 border-t border-gray-200 pt-3">
                        <span className="font-bold text-gray-900">Total:</span>
                        <span className="text-xl font-bold text-sky-600">Tk. {getCartTotal() + calculateDeliveryChargeForCart(getCartTotal())}</span>
                      </div>
                      <button
                        onClick={() => {
                          setShowCart(false);
                          setShowCartSuccessModal(true);
                        }}
                        className="w-full px-4 py-3 bg-sky-500 text-white rounded-lg hover:bg-sky-600 transition-colors font-semibold"
                      >
                        Checkout
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Image (Compact) */}
          <div className="lg:col-span-1">
            <div className="sticky top-8">
              <div className="rounded-xl overflow-hidden shadow-xl border-2 border-gray-100">
                <img
                  src={meal.strMealThumb || 'https://via.placeholder.com/400x300'}
                  alt={meal.strMeal}
                  className="w-full h-64 object-cover"
                />
              </div>
              
              {/* Quick Info Card */}
              <div className="mt-4 p-4 bg-gradient-to-br from-sky-50 to-white rounded-xl border border-sky-100 shadow-md">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-2xl font-bold text-sky-600">Tk. {price}</span>
                  <span className="text-sm text-gray-500">per item</span>
                </div>
                
                {/* Quantity Selector */}
                <div className="mb-4">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Quantity</label>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      className="w-10 h-10 flex items-center justify-center bg-gray-200 hover:bg-gray-300 rounded-lg transition-colors font-bold text-gray-700"
                    >
                      −
                    </button>
                    <div className="flex-1 text-center">
                      <span className="text-xl font-bold text-gray-900">{quantity}</span>
                    </div>
                    <button
                      onClick={() => setQuantity(quantity + 1)}
                      className="w-10 h-10 flex items-center justify-center bg-gray-200 hover:bg-gray-300 rounded-lg transition-colors font-bold text-gray-700"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Total Price */}
                <div className="mb-4 p-3 bg-white rounded-lg border border-gray-200">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Total:</span>
                    <span className="text-xl font-bold text-sky-600">Tk. {price * quantity}</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="space-y-3">
                  <button 
                    onClick={() => {
                      addToCart(meal, quantity);
                    }}
                    className="w-full px-4 py-3 bg-sky-500 text-white rounded-lg hover:bg-sky-600 transition-all duration-200 font-semibold shadow-md hover:shadow-lg flex items-center justify-center gap-2"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    Add to Cart
                  </button>
                  <button 
                    onClick={handleOrderNow}
                    className="w-full px-4 py-3 bg-gradient-to-r from-sky-600 to-sky-700 text-white rounded-lg hover:from-sky-700 hover:to-sky-800 transition-all duration-200 font-semibold shadow-md hover:shadow-lg"
                  >
                    Order Now
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column - Details */}
          <div className="lg:col-span-2">
            <h1 className="text-4xl font-bold text-black mb-4">{meal.strMeal}</h1>
            
            {/* Category and Area */}
            <div className="flex items-center gap-3 mb-6">
              <span className="px-4 py-2 bg-sky-100 text-sky-700 rounded-full text-sm font-semibold">
                {meal.strCategory}
              </span>
              <span className="px-4 py-2 bg-gray-100 text-gray-700 rounded-full text-sm font-semibold">
                {meal.strArea}
              </span>
            </div>

            {/* Ingredients */}
            {ingredients.length > 0 && (
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-black mb-4 flex items-center gap-2">
                  <svg className="w-6 h-6 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                  </svg>
                  Ingredients
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {ingredients.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 bg-gradient-to-r from-gray-50 to-white rounded-lg border border-gray-200 hover:border-sky-300 hover:shadow-sm transition-all"
                    >
                      <span className="text-gray-800 font-medium">{item.ingredient}</span>
                      {item.measure && (
                        <span className="text-gray-600 text-sm bg-sky-50 text-sky-700 px-3 py-1 rounded-full font-medium">
                          {item.measure}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Instructions */}
            {meal.strInstructions && (
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-black mb-4 flex items-center gap-2">
                  <svg className="w-6 h-6 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Instructions
                </h2>
                <div className="space-y-3">
                  {instructions.map((step, idx) => (
                    <div key={idx} className="flex gap-4 p-4 bg-gradient-to-r from-gray-50 to-white rounded-lg border border-gray-200 hover:border-sky-300 hover:shadow-sm transition-all">
                      <div className="flex-shrink-0 w-8 h-8 bg-sky-500 text-white rounded-full flex items-center justify-center font-bold text-sm">
                        {idx + 1}
                      </div>
                      <p className="text-gray-700 leading-relaxed flex-1">{step.trim()}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tags */}
            {meal.strTags && (
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-black mb-3 flex items-center gap-2">
                  <svg className="w-5 h-5 text-sky-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
                  </svg>
                  Tags
                </h3>
                <div className="flex flex-wrap gap-2">
                  {meal.strTags.split(',').map((tag, idx) => (
                    <span
                      key={idx}
                      className="px-4 py-2 bg-sky-100 text-sky-700 rounded-full text-sm font-medium hover:bg-sky-200 transition-colors"
                    >
                      {tag.trim()}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* YouTube Link */}
            {meal.strYoutube && (
              <div className="mb-6">
                <a
                  href={meal.strYoutube}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-all duration-200 font-semibold shadow-md hover:shadow-lg"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                  </svg>
                  Watch on YouTube
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Order Modal - 2 Steps */}
      {showSuccessModal && (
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
                    src={meal.strMealThumb || 'https://via.placeholder.com/80x80'}
                    alt={meal.strMeal}
                    className="w-20 h-20 rounded-lg object-cover"
                  />
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900">{meal.strMeal}</h3>
                    <p className="text-sm text-gray-600">{meal.strCategory}</p>
                    <p className="text-lg font-bold text-sky-600 mt-1">Tk. {price}</p>
                  </div>
                </div>

                {/* Quantity Selector */}
                <div className="mb-6">
                  <label className="block text-sm font-semibold text-gray-700 mb-3 text-center">Quantity</label>
                  <div className="flex items-center justify-center gap-4">
                    <button
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      className="w-12 h-12 flex items-center justify-center bg-gray-200 hover:bg-gray-300 rounded-lg transition-colors font-bold text-gray-700 text-xl"
                    >
                      −
                    </button>
                    <div className="w-20 text-center">
                      <span className="text-3xl font-bold text-gray-900">{quantity}</span>
                    </div>
                    <button
                      onClick={() => setQuantity(quantity + 1)}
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
                    <span className="font-medium text-gray-900">Tk. {subtotal}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Delivery Charge:</span>
                    <span className="font-medium text-gray-900">Tk. {deliveryCharge}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold border-t border-gray-300 pt-2 mt-2">
                    <span className="text-gray-900">Grand Total:</span>
                    <span className="text-sky-600">Tk. {grandTotal}</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setShowSuccessModal(false);
                      setModalStep(1);
                    }}
                    className="flex-1 px-4 py-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirmOrder}
                    className="flex-1 px-4 py-3 bg-sky-500 text-white rounded-lg hover:bg-sky-600 transition-colors font-semibold"
                  >
                    Confirm Order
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
                      src={meal.strMealThumb || 'https://via.placeholder.com/80x80'}
                      alt={meal.strMeal}
                      className="w-16 h-16 rounded-lg object-cover"
                    />
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-900">{meal.strMeal}</h3>
                      <p className="text-sm text-gray-600">{meal.strCategory}</p>
                      <p className="text-sm text-gray-500">Quantity: {quantity}</p>
                    </div>
                  </div>

                  {/* Price Summary */}
                  <div className="border-t border-gray-200 pt-3 space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Subtotal:</span>
                      <span className="font-medium text-gray-900">Tk. {subtotal}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Delivery Charge:</span>
                      <span className="font-medium text-gray-900">Tk. {deliveryCharge}</span>
                    </div>
                    <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2">
                      <span className="text-gray-900">Grand Total:</span>
                      <span className="text-sky-600">Tk. {grandTotal}</span>
                    </div>
                  </div>
                </div>

                {/* Close Button */}
                <button
                  onClick={() => {
                    setShowSuccessModal(false);
                    setModalStep(1);
                  }}
                  className="w-full px-4 py-3 bg-sky-500 text-white rounded-lg hover:bg-sky-600 transition-colors font-semibold"
                >
                  Close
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
                  <span className="font-medium text-gray-900">Tk. {calculateDeliveryChargeForCart(getCartTotal())}</span>
                </div>
                <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2">
                  <span className="text-gray-900">Grand Total:</span>
                  <span className="text-sky-600">Tk. {getCartTotal() + calculateDeliveryChargeForCart(getCartTotal())}</span>
                </div>
              </div>
            </div>

            {/* Close Button */}
            <button
              onClick={() => {
                setShowCartSuccessModal(false);
                setCart([]);
                localStorage.setItem('cart', JSON.stringify([]));
              }}
              className="w-full px-4 py-3 bg-sky-500 text-white rounded-lg hover:bg-sky-600 transition-colors font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
