class WeatherApp {
    constructor() {
        this.apiKey = "dcaf028eba2b955a648e02219c8b6347";
        this.unit = "metric";
        this.currentCity = null;
        this.isDarkTheme = false;
        this.weatherData = null;
        
        this.initElements();
        this.bindEvents();
        this.initApp();
    }
    
    initElements() {
        // Inputs & Buttons
        this.cityInput = document.getElementById('cityInput');
        this.searchBtn = document.getElementById('searchBtn');
        this.clearBtn = document.getElementById('clearBtn');
        this.locationBtn = document.getElementById('locationBtn');
        this.refreshBtn = document.getElementById('refreshBtn');
        this.themeToggle = document.getElementById('themeToggle');
        
        // Display elements
        this.locationName = document.getElementById('locationName');
        this.currentTemp = document.getElementById('currentTemp');
        this.weatherIcon = document.getElementById('weatherIcon');
        this.weatherDesc = document.getElementById('weatherDesc');
        this.currentDate = document.getElementById('currentDate');
        this.currentTime = document.getElementById('currentTime');
        
        // Forecast containers
        this.hourlyForecast = document.getElementById('hourlyForecast');
        this.dailyForecast = document.getElementById('dailyForecast');
        this.horizontalDetails = document.getElementById('horizontalDetails');
        
        // Stats
        this.tempRange = document.getElementById('tempRange');
        this.rainChance = document.getElementById('rainChance');
        this.snowChance = document.getElementById('snowChance');
        this.cloudCover = document.getElementById('cloudCover');
        
        // Other
        this.loadingOverlay = document.getElementById('loadingOverlay');
        this.suggestions = document.getElementById('suggestions');
        this.unitBtns = document.querySelectorAll('.unit-btn');
    }
    
    bindEvents() {
        // Search events
        this.searchBtn.addEventListener('click', () => this.handleSearch());
        this.cityInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.handleSearch();
        });
        
        // Input events
        this.cityInput.addEventListener('input', () => this.handleInput());
        this.clearBtn.addEventListener('click', () => this.clearSearch());
        
        // Control events
        this.locationBtn.addEventListener('click', () => this.getLocationWeather());
        this.refreshBtn.addEventListener('click', () => this.refreshWeather());
        this.themeToggle.addEventListener('click', () => this.toggleTheme());
        
        // Unit toggle
        this.unitBtns.forEach(btn => {
            btn.addEventListener('click', (e) => this.changeUnit(e.target.dataset.unit));
        });
    }
    
    async initApp() {
        // Load saved preferences
        this.loadPreferences();
        
        // Set initial time
        this.updateDateTime();
        
        // Try geolocation first, then saved city
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    await this.getWeatherByCoords(position.coords.latitude, position.coords.longitude);
                },
                (error) => {
                    console.log('Geolocation error:', error);
                    // Fallback to saved city
                    const savedCity = localStorage.getItem('lastCity');
                    if (savedCity) {
                        this.fetchWeather(savedCity);
                    } else {
                        // Default city
                        this.fetchWeather('London');
                    }
                },
                {
                    enableHighAccuracy: true,
                    timeout: 5000,
                    maximumAge: 0
                }
            );
        } else {
            const savedCity = localStorage.getItem('lastCity');
            if (savedCity) {
                this.fetchWeather(savedCity);
            } else {
                this.fetchWeather('London');
            }
        }
        
        // Update time every minute
        setInterval(() => this.updateDateTime(), 60000);
    }
    
    async handleSearch() {
        const city = this.cityInput.value.trim();
        if (!city) {
            this.showError('Please enter a city name');
            return;
        }
        await this.fetchWeather(city);
    }
    
    async handleInput() {
        const query = this.cityInput.value.trim();
        this.clearBtn.style.display = query ? 'block' : 'none';
        
        if (query.length >= 2) {
            await this.showSuggestions(query);
        } else {
            this.suggestions.style.display = 'none';
        }
    }
    
    async showSuggestions(query) {
        try {
            const response = await fetch(
                `https://api.openweathermap.org/geo/1.0/direct?q=${query}&limit=5&appid=${this.apiKey}`
            );
            
            if (!response.ok) throw new Error('Failed to fetch suggestions');
            
            const data = await response.json();
            
            if (data.length > 0) {
                this.suggestions.innerHTML = data.map(city => `
                    <div class="suggestion-item" data-city="${city.name},${city.country}">
                        <i class="fas fa-map-marker-alt"></i>
                        <div>
                            <strong>${city.name}</strong>
                            <div>${city.state ? city.state + ', ' : ''}${city.country}</div>
                        </div>
                    </div>
                `).join('');
                
                this.suggestions.style.display = 'block';
                
                // Add click handlers
                document.querySelectorAll('.suggestion-item').forEach(item => {
                    item.addEventListener('click', () => {
                        const cityName = item.dataset.city.split(',')[0];
                        this.cityInput.value = cityName;
                        this.suggestions.style.display = 'none';
                        this.fetchWeather(cityName);
                    });
                });
            } else {
                this.suggestions.style.display = 'none';
            }
        } catch (error) {
            console.error('Error fetching suggestions:', error);
            this.suggestions.style.display = 'none';
        }
    }
    
    clearSearch() {
        this.cityInput.value = '';
        this.clearBtn.style.display = 'none';
        this.suggestions.style.display = 'none';
        this.cityInput.focus();
    }
    
    async fetchWeather(city) {
        this.showLoading(true);
        
        try {
            // Fetch current weather
            const weatherResponse = await fetch(
                `https://api.openweathermap.org/data/2.5/weather?q=${city}&appid=${this.apiKey}&units=${this.unit}`
            );
            
            if (!weatherResponse.ok) {
                if (weatherResponse.status === 404) {
                    throw new Error('City not found. Please check the city name.');
                } else {
                    throw new Error('Failed to fetch weather data');
                }
            }
            
            const weatherData = await weatherResponse.json();
            this.weatherData = weatherData;
            this.currentCity = city;
            
            // Save to localStorage
            localStorage.setItem('lastCity', city);
            localStorage.setItem('lastWeather', JSON.stringify(weatherData));
            
            // Fetch forecast data
            await this.fetchForecastData(weatherData.coord.lat, weatherData.coord.lon);
            
            // Display all data
            this.displayCurrentWeather(weatherData);
            this.updateBackground(weatherData.weather[0].main);
            
        } catch (error) {
            this.showError(error.message);
            // Try to show cached data
            this.loadCachedData();
        } finally {
            this.showLoading(false);
        }
    }
    
    async fetchForecastData(lat, lon) {
        try {
            // Fetch 5-day forecast for hourly and 7-day data
            const forecastResponse = await fetch(
                `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${this.apiKey}&units=${this.unit}`
            );
            
            if (!forecastResponse.ok) throw new Error('Failed to fetch forecast data');
            
            const forecastData = await forecastResponse.json();
            this.forecastData = forecastData;
            
            // Display forecasts
            this.displayHourlyForecast(forecastData.list);
            this.display7DayForecast(forecastData.list);
            
        } catch (error) {
            console.error('Error fetching forecast:', error);
            this.showNotification('Could not load forecast data', 'info');
        }
    }
    
    async getWeatherByCoords(lat, lon) {
        try {
            const response = await fetch(
                `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${this.apiKey}&units=${this.unit}`
            );
            
            if (!response.ok) throw new Error('Failed to get location weather');
            
            const data = await response.json();
            this.currentCity = data.name;
            this.cityInput.value = data.name;
            await this.fetchWeather(data.name);
            
        } catch (error) {
            this.showError('Unable to get weather for your location');
        }
    }
    
    displayCurrentWeather(data) {
        // Update main display
        this.locationName.textContent = `${data.name}, ${data.sys.country}`;
        this.currentTemp.textContent = Math.round(data.main.temp);
        this.weatherDesc.textContent = data.weather[0].description.charAt(0).toUpperCase() + 
                                      data.weather[0].description.slice(1);

        // Update icon
        const iconCode = data.weather[0].icon;
        this.weatherIcon.src = `https://openweathermap.org/img/wn/${iconCode}@4x.png`;
        this.weatherIcon.alt = data.weather[0].main;
        
        // Update stats cards
        this.tempRange.textContent = `${Math.round(data.main.temp_max)}° / ${Math.round(data.main.temp_min)}°`;
        this.cloudCover.textContent = `${data.clouds.all}%`;
        this.rainChance.textContent = 'rain' in data ? '60%' : '0%';
        this.snowChance.textContent = 'snow' in data ? '60%' : '0%';
        
        // Update horizontal details
        this.updateHorizontalDetails(data);
    }
    
    updateHorizontalDetails(data) {
        const windUnit = this.unit === 'metric' ? 'm/s' : 'mph';
        const visibilityKm = (data.visibility / 1000).toFixed(1);
        
        const detailsHTML = `
            <div class="detail-card-horizontal">
                <i class="fas fa-temperature-high"></i>
                <span class="detail-label">Feels Like</span>
                <span class="detail-value">${Math.round(data.main.feels_like)}°</span>
            </div>
            <div class="detail-card-horizontal">
                <i class="fas fa-tint"></i>
                <span class="detail-label">Humidity</span>
                <span class="detail-value">${data.main.humidity}%</span>
            </div>
            <div class="detail-card-horizontal">
                <i class="fas fa-wind"></i>
                <span class="detail-label">Wind Speed</span>
                <span class="detail-value">${data.wind.speed} ${windUnit}</span>
            </div>
          
            <div class="detail-card-horizontal">
                <i class="fas fa-eye"></i>
                <span class="detail-label">Visibility</span>
                <span class="detail-value">${visibilityKm} km</span>
            </div>
            <div class="detail-card-horizontal">
                <i class="fas fa-sun"></i>
                <span class="detail-label">Sunrise</span>
                <span class="detail-value">${this.formatTime(data.sys.sunrise)}</span>
            </div>
            <div class="detail-card-horizontal">
                <i class="fas fa-moon"></i>
                <span class="detail-label">Sunset</span>
                <span class="detail-value">${this.formatTime(data.sys.sunset)}</span>
            </div>
        `;
        
        this.horizontalDetails.innerHTML = detailsHTML;
    }
    
    displayHourlyForecast(forecastList) {
        const next12Hours = forecastList.slice(0, 12);
        const now = new Date();
        
        this.hourlyForecast.innerHTML = next12Hours.map((hour, index) => {
            const time = new Date(hour.dt * 1000);
            const hourString = time.getHours().toString().padStart(2, '0') + ':00';
            const isCurrentHour = index === 0;
            
            // Calculate precipitation probability
            const popPercentage = Math.round((hour.pop || 0) * 100);
            
            return `
                <div class="hourly-item ${isCurrentHour ? 'active' : ''}">
                    <div class="hour">${hourString}</div>
                    <img src="https://openweathermap.org/img/wn/${hour.weather[0].icon}@2x.png" 
                         alt="${hour.weather[0].description}"
                         title="${hour.weather[0].description}">
                    <div class="temp">${Math.round(hour.main.temp)}°</div>
                    <div class="pop">${popPercentage}%</div>
                </div>
            `;
        }).join('');
    }
    
    display7DayForecast(forecastList) {
        // Group forecasts by day
        const dailyForecasts = {};
        
        forecastList.forEach(forecast => {
            const date = new Date(forecast.dt * 1000);
            const dateString = date.toDateString();
            
            if (!dailyForecasts[dateString]) {
                dailyForecasts[dateString] = {
                    date: date,
                    forecasts: [],
                    temp_min: forecast.main.temp_min,
                    temp_max: forecast.main.temp_max,
                    icon: forecast.weather[0].icon,
                    description: forecast.weather[0].description,
                    pop: forecast.pop || 0
                };
            } else {
                // Update min/max temperatures
                dailyForecasts[dateString].temp_min = Math.min(dailyForecasts[dateString].temp_min, forecast.main.temp_min);
                dailyForecasts[dateString].temp_max = Math.max(dailyForecasts[dateString].temp_max, forecast.main.temp_max);
                
                // Update precipitation probability to max of the day
                dailyForecasts[dateString].pop = Math.max(dailyForecasts[dateString].pop, forecast.pop || 0);
                
                dailyForecasts[dateString].forecasts.push(forecast);
            }
        });
        
        // Convert to array and get next 7 days (excluding today)
        const today = new Date().toDateString();
        const dailyArray = Object.values(dailyForecasts)
            .filter(day => day.date.toDateString() !== today)
            .slice(0, 7);
        
        // Create headers
        const headersHTML = `
            <div class="daily-headers">
                <div class="header-item">Day</div>
                <div class="header-item">Weather</div>
                <div class="header-item">Temperature</div>
                <div class="header-item">Rain</div>
            </div>
        `;
        
        // Create daily items
        const dailyItemsHTML = dailyArray.map(day => {
            const dayName = day.date.toLocaleDateString('en-US', { weekday: 'short' });
            const dateNum = day.date.getDate();
            const popPercentage = Math.round(day.pop * 100);
            
            return `
                <div class="daily-item">
                    <div class="day">${dayName} ${dateNum}</div>
                    <img src="https://openweathermap.org/img/wn/${day.icon}@2x.png" 
                         alt="${day.description}"
                         title="${day.description}">
                    <div class="temp-range">
                        ${Math.round(day.temp_max)}° / ${Math.round(day.temp_min)}°
                    </div>
                    <div class="pop">${popPercentage}%</div>
                </div>
            `;
        }).join('');
        
        this.dailyForecast.innerHTML = headersHTML + dailyItemsHTML;
    }
    
    updateBackground(weatherCondition) {
        // Remove all weather classes
        document.body.classList.remove('clear-bg', 'clouds-bg', 'rain-bg', 'snow-bg', 'thunder-bg');
        
        // Add appropriate background class
        switch(weatherCondition.toLowerCase()) {
            case 'clear':
                document.body.classList.add('clear-bg');
                break;
            case 'clouds':
                document.body.classList.add('clouds-bg');
                break;
            case 'rain':
            case 'drizzle':
                document.body.classList.add('rain-bg');
                break;
            case 'snow':
                document.body.classList.add('snow-bg');
                break;
            case 'thunderstorm':
                document.body.classList.add('thunder-bg');
                break;
            default:
                // Default gradient
                document.body.style.background = this.isDarkTheme 
                    ? 'linear-gradient(135deg, #2d3748 0%, #1a202c 100%)'
                    : 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)';
                break;
        }
    }
    
    updateDateTime() {
        const now = new Date();
        
        // Format date
        const dateOptions = { 
            weekday: 'long', 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric' 
        };
        this.currentDate.textContent = now.toLocaleDateString('en-US', dateOptions);
        
        // Format time
        const timeOptions = { 
            hour: 'numeric', 
            minute: '2-digit', 
            hour12: true 
        };
        this.currentTime.textContent = now.toLocaleTimeString('en-US', timeOptions);
    }
    
    formatTime(timestamp) {
        return new Date(timestamp * 1000).toLocaleTimeString('en-US', {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true
        });
    }
    
    changeUnit(newUnit) {
        if (this.unit === newUnit) return;
        
        this.unit = newUnit;
        
        // Update active button
        this.unitBtns.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.unit === newUnit);
        });
        
        // Update temperature unit display
        const tempUnit = newUnit === 'metric' ? '°C' : '°F';
        document.querySelector('.temp-unit').textContent = tempUnit;
        
        // Refresh weather with new unit
        if (this.currentCity) {
            this.fetchWeather(this.currentCity);
        }
        
        // Save preference
        localStorage.setItem('preferredUnit', newUnit);
    }
    
    toggleTheme() {
        this.isDarkTheme = !this.isDarkTheme;
        document.body.setAttribute('data-theme', this.isDarkTheme ? 'dark' : 'light');
        
        // Update icon
        const themeIcon = this.themeToggle.querySelector('i');
        themeIcon.className = this.isDarkTheme ? 'fas fa-sun' : 'fas fa-moon';
        
        // Save preference
        localStorage.setItem('darkTheme', this.isDarkTheme);
        
        // Update background if no specific weather background is set
        if (!document.body.classList.contains('clear-bg') && 
            !document.body.classList.contains('clouds-bg') && 
            !document.body.classList.contains('rain-bg') && 
            !document.body.classList.contains('snow-bg') && 
            !document.body.classList.contains('thunder-bg')) {
            
            document.body.style.background = this.isDarkTheme 
                ? 'linear-gradient(135deg, #2d3748 0%, #1a202c 100%)'
                : 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)';
        }
    }
    
    getLocationWeather() {
        if (navigator.geolocation) {
            this.showNotification('Getting your location...', 'info');
            
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    this.getWeatherByCoords(position.coords.latitude, position.coords.longitude);
                },
                (error) => {
                    let errorMessage = 'Please enable location access';
                    switch(error.code) {
                        case error.PERMISSION_DENIED:
                            errorMessage = 'Location access denied. Please allow location access.';
                            break;
                        case error.POSITION_UNAVAILABLE:
                            errorMessage = 'Location information unavailable.';
                            break;
                        case error.TIMEOUT:
                            errorMessage = 'Location request timed out.';
                            break;
                    }
                    this.showError(errorMessage);
                },
                {
                    enableHighAccuracy: true,
                    timeout: 10000,
                    maximumAge: 0
                }
            );
        } else {
            this.showError('Geolocation is not supported by your browser');
        }
    }
    
    refreshWeather() {
        if (this.currentCity) {
            this.fetchWeather(this.currentCity);
            
            // Add rotation animation
            const refreshIcon = this.refreshBtn.querySelector('i');
            refreshIcon.classList.add('fa-spin');
            setTimeout(() => {
                refreshIcon.classList.remove('fa-spin');
            }, 1000);
            
            this.showNotification('Refreshing weather data...', 'info');
        } else {
            this.showError('No city selected to refresh');
        }
    }
    
    loadPreferences() {
        // Load unit preference
        const savedUnit = localStorage.getItem('preferredUnit');
        if (savedUnit) {
            this.changeUnit(savedUnit);
        }
        
        // Load theme preference
        const savedTheme = localStorage.getItem('darkTheme');
        if (savedTheme === 'true') {
            this.toggleTheme();
        }
    }
    
    loadCachedData() {
        const cachedWeather = localStorage.getItem('lastWeather');
        if (cachedWeather) {
            try {
                const data = JSON.parse(cachedWeather);
                this.displayCurrentWeather(data);
                this.showNotification('Showing cached weather data', 'info');
            } catch (error) {
                console.error('Error loading cached data:', error);
            }
        }
    }
    
    showLoading(show) {
        this.loadingOverlay.style.display = show ? 'flex' : 'none';
    }
    
    showError(message) {
        Swal.fire({
            icon: 'error',
            title: 'Oops...',
            text: message,
            confirmButtonText: 'OK',
            confirmButtonColor: '#4361ee',
            background: 'var(--bg-card)',
            color: 'var(--text-primary)',
            customClass: {
                popup: 'sweet-alert-popup'
            }
        });
    }
    
    showNotification(message, type = 'info') {
        // Remove existing notifications
        document.querySelectorAll('.toast-notification').forEach(toast => toast.remove());
        
        const toast = document.createElement('div');
        toast.className = `toast-notification toast-${type}`;
        toast.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check-circle' : 
                               type === 'error' ? 'exclamation-circle' : 
                               'info-circle'}"></i>
            <span>${message}</span>
        `;
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.style.animation = 'slideOut 0.3s ease forwards';
            setTimeout(() => {
                if (toast.parentNode) {
                    toast.remove();
                }
            }, 300);
        }, 3000);
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    const weatherApp = new WeatherApp();
    
    // Close suggestions when clicking outside
    document.addEventListener('click', (e) => {
        const suggestions = document.getElementById('suggestions');
        const cityInput = document.getElementById('cityInput');
        
        if (suggestions && cityInput && 
            !cityInput.contains(e.target) && 
            !suggestions.contains(e.target)) {
            suggestions.style.display = 'none';
        }
    });
    
    // Add CSS for SweetAlert2 dark theme compatibility
    const sweetAlertStyle = document.createElement('style');
    sweetAlertStyle.textContent = `
        .sweet-alert-popup {
            border-radius: var(--border-radius) !important;
        }
        
        .swal2-title {
            color: var(--text-primary) !important;
        }
        
        .swal2-html-container {
            color: var(--text-secondary) !important;
        }
    `;
    document.head.appendChild(sweetAlertStyle);
});

// Add CSS for animations
const animationStyle = document.createElement('style');
animationStyle.textContent = `
    .fade-in {
        animation: fadeIn 0.5s ease;
    }
    
    .slide-up {
        animation: slideUp 0.5s ease;
    }
    
    @keyframes slideUp {
        from { transform: translateY(20px); opacity: 0; }
        to { transform: translateY(0); opacity: 1; }
    }
    
    .pulse {
        animation: pulse 2s infinite;
    }
    
    @keyframes pulse {
        0% { transform: scale(1); }
        50% { transform: scale(1.05); }
        100% { transform: scale(1); }
    }
`;
document.head.appendChild(animationStyle);