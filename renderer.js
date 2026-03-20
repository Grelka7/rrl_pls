// Добавить глобальные стили для модальных окон и исправления отображения пропусков
const style = document.createElement('style');
style.textContent = `
    .modal-content {
        max-width: calc(100% - 5px) !important;
        max-height: calc(100vh - 60px) !important;
        margin: auto !important;
        box-sizing: border-box !important;
    }
    
    /* Стили для переключения между пропусками */
    .app-container {
        position: relative;
        width: 100%;
        height: 100vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
    }
    
    .pass-tabs {
        display: flex;
        justify-content: center;
        gap: 10px;
        padding: 10px;
        background: #f5f5f5;
        border-bottom: 1px solid #ddd;
        flex-shrink: 0;
    }
    
    .pass-tab {
        padding: 8px 20px;
        background: #e0e0e0;
        color: #333;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 14px;
        transition: all 0.2s ease;
    }
    
    .pass-tab.active {
        background: #667eea;
        color: white;
    }
    
    .pass-container {
        display: none !important;
        margin: 0 auto !important;
        flex-shrink: 0;
    }
    
    .pass-container.active-pass {
        display: block !important;
    }
    
    /* ИСПРАВЛЕНИЕ: Стили для поля ответственного за ТМЦ */
    .responsible-field .pass-field-content {
        display: flex !important;
        align-items: baseline !important;
        flex-wrap: wrap !important;
        margin-bottom: 2px !important;
    }
    
    .responsible-field .field-label {
        margin-right: 10px !important;
        white-space: nowrap !important;
    }
    
    .responsible-field .field-value {
        font-weight: normal !important;
    }
    
    .responsible-field .pass-field-sublabel {
        margin-left: 0 !important;
        text-align: left !important;
        font-size: 6.84pt !important;
    }
    
    /* Стили для печати двух пропусков */
    @media print {
        body.printing-both .pass-container {
            display: block !important;
            page-break-inside: avoid;
        }
        
        body.printing-both .pass-tabs,
        body.printing-both .pass-tab {
            display: none !important;
        }
        
        body.printing-both .app-container {
            display: flex;
            flex-direction: row;
            justify-content: center;
            gap: 10mm;
            padding: 10mm;
        }
        
        body.printing-both .pass-container {
            width: 90mm;
            height: 133mm;
            border: 1px solid #000;
        }
        
        /* Стили для печати */
        .responsible-field .pass-field-content {
            display: flex !important;
            align-items: baseline !important;
        }
    }
    
    /* Стили для истории пропусков */
    .history-item {
        padding: 12px 16px;
        border-bottom: 1px solid #f0f0f0;
        cursor: pointer;
        transition: all 0.2s ease;
        display: flex;
        justify-content: space-between;
        align-items: center;
    }
    
    .history-item:hover {
        background: #f8f9ff;
        transform: translateX(2px);
    }
    
    .history-item-number {
        font-weight: 500;
        color: #667eea;
        font-size: 14px;
        min-width: 80px;
    }
    
    .history-item-info {
        flex: 1;
        font-size: 13px;
        color: #333;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin: 0 10px;
    }
    
    .history-item-date {
        font-size: 12px;
        color: #999;
        min-width: 100px;
        text-align: right;
    }
    
    .history-loading {
        padding: 40px;
        text-align: center;
        color: #999;
        font-size: 14px;
    }
    
    .history-empty {
        padding: 40px;
        text-align: center;
        color: #999;
        font-size: 14px;
    }
    
    .search-input {
        width: 100%;
        padding: 10px 14px;
        border: 1px solid #e0e0e0;
        border-radius: 6px;
        font-size: 14px;
        outline: none;
        transition: all 0.2s ease;
        margin-bottom: 15px;
        box-sizing: border-box;
    }
    
    .search-input:focus {
        border-color: #667eea;
        box-shadow: 0 0 0 2px rgba(102, 126, 234, 0.1);
    }
    
    .history-list {
        overflow-y: auto;
        max-height: 400px;
        border: 1px solid #f0f0f0;
        border-radius: 6px;
    }

    /* Стили для анимации модальных окон */
    @keyframes modalContentAppear {
        from { 
            opacity: 0;
            transform: scale(0.95);
        }
        to { 
            opacity: 1;
            transform: scale(1);
        }
    }
    @keyframes modalContentDisappear {
        from { 
            opacity: 1;
            transform: scale(1);
        }
        to { 
            opacity: 0;
            transform: scale(0.95);
        }
    }
    @keyframes fadeOut {
        from { opacity: 1; }
        to { opacity: 0; }
    }
    .modal {
        transition: background-color 0.1s ease-out;
    }
    .modal-content {
        will-change: transform, opacity;
        transition: opacity 0.1s ease-out, transform 0.1s ease-out;
    }
`;
document.head.appendChild(style);

const { ipcRenderer } = require('electron');
let currentDictionary = '';
let editItemId = null;
let currentPassNumber = 1;
let modalHistory = [];
let activePass = 1; // 1 или 2
let isPrinting = false; // Флаг для предотвращения повторной печати

// Инициализация при загрузке
document.addEventListener('DOMContentLoaded', async () => {
    console.log('DOM загружен, инициализируем...'); 
    
    try {
        // Ждем инициализации базы данных
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Загружаем следующий номер пропуска из базы данных
        await loadNextPassNumber();
        
        // Устанавливаем текущую дату
        setCurrentDate();
        
        // Загружаем данные из базы
        await loadDataFromDatabase();
        
        // Инициализируем текстовые поля ТМЦ для обоих пропусков
        initTmcTextareas();
        
        // Загружаем сохраненные значения формы из localStorage (КРОМЕ ТРАНСПОРТА)
        loadFormData();
        
        // Инициализируем обработчики событий
        initEventHandlers();
        
        // Синхронизируем второй пропуск с первым
        syncPass2WithPass1();
        
        // Инициализируем обработчики кнопок печати
        initPrintButtons();
        
        console.log('Инициализация завершена успешно');
    } catch (error) {
        console.error('Ошибка инициализации:', error);
        alert('Ошибка инициализации базы данных. Пожалуйста, перезагрузите приложение.');
    }
});

// Инициализация обработчиков кнопок печати
function initPrintButtons() {
    const printBtn1 = document.getElementById('print-btn-1');
    const printBtn2 = document.getElementById('print-btn-2');
    
    if (printBtn1) {
        printBtn1.addEventListener('click', handlePrintClick);
    }
    
    if (printBtn2) {
        printBtn2.addEventListener('click', handlePrintClick);
    }
}

// Обработчик клика по кнопке печати
async function handlePrintClick(e) {
    e.preventDefault();
    e.stopPropagation();
    
    // Предотвращаем повторные вызовы
    if (isPrinting) {
        console.log('Печать уже выполняется...');
        return;
    }
    
    isPrinting = true;
    console.log('Начало процесса печати...');
    
    try {
        // Получаем текущие номера пропусков (которые отображаются на экране)
        const currentPass1Number = document.getElementById('pass1-number').textContent;
        const currentPass2Number = document.getElementById('pass2-number').textContent;
        
        console.log('Текущие номера пропусков перед печатью:', currentPass1Number, currentPass2Number);
        
        // Проверяем значения транспорта перед сохранением
        const vehicle1 = document.getElementById('pass1-vehicle').textContent;
        const vehicle2 = document.getElementById('pass2-vehicle').textContent;
        console.log('Транспорт перед печатью - пропуск 1:', vehicle1, 'пропуск 2:', vehicle2);
        
        // Сохраняем данные формы перед печатью (без изменения номеров)
        saveFormData();
        
        // Сохраняем оба пропуска с ТЕКУЩИМИ номерами
        await saveCurrentPassWithNumber(1, currentPass1Number);
        await saveCurrentPassWithNumber(2, currentPass2Number);
        
        // Добавляем класс для печати двух пропусков
        document.body.classList.add('printing-both');
        
        // Небольшая задержка перед печатью, чтобы убедиться, что все данные отобразились
        setTimeout(() => {
            // Выполняем печать
            window.print();
            
            console.log('Процесс печати завершен успешно');
            
            // Увеличиваем номера ТОЛЬКО ПОСЛЕ ПЕЧАТИ
            const newPass1Number = parseInt(currentPass1Number) + 2;
            const newPass2Number = parseInt(currentPass2Number) + 2;
            
            document.getElementById('pass1-number').textContent = newPass1Number;
            document.getElementById('pass2-number').textContent = newPass2Number;
            
            // Обновляем currentPassNumber для дальнейшей работы
            currentPassNumber = newPass1Number;
            
            // Сохраняем новый номер в localStorage и базе данных
            localStorage.setItem('lastPassNumber', currentPassNumber);
            ipcRenderer.invoke('database:updatePassNumber', currentPassNumber).catch(err => {
                console.warn('Не удалось обновить номер в БД:', err);
            });
            
            // Очищаем поле транспорта ПОСЛЕ ПЕЧАТИ
            document.getElementById('pass1-vehicle').textContent = '';
            document.getElementById('pass2-vehicle').textContent = '';
            
            // Сбрасываем флаг и классы после печати
            setTimeout(() => {
                document.body.classList.remove('printing-both');
                isPrinting = false;
            }, 1000);
        }, 100);
        
    } catch (error) {
        console.error('Ошибка при печати:', error);
        alert('Ошибка при сохранении пропуска: ' + error.message);
        isPrinting = false;
        document.body.classList.remove('printing-both');
    }
}

// Новая функция для сохранения пропуска с конкретным номером
async function saveCurrentPassWithNumber(passNumber, passNumberValue) {
    console.log(`Сохранение пропуска №${passNumber} с номером ${passNumberValue}...`);
    
    try {
        const prefix = `pass${passNumber}`;
        
        const presenter = document.getElementById(`${prefix}-presenter`)?.textContent || '';
        const organization = document.getElementById(`${prefix}-organization`)?.textContent || '';
        const destination = document.getElementById(`${prefix}-destination`)?.textContent || '';
        const vehicle = document.getElementById(`${prefix}-vehicle`)?.textContent || '';
        const responsible = document.getElementById(`${prefix}-responsible`)?.textContent || '';
        const tmcTextarea = document.getElementById(`${prefix}-tmc`);
        const tmcName = tmcTextarea ? tmcTextarea.value : '';
        const quantity = document.getElementById(`${prefix}-quantity`)?.textContent || '';
        const permission = document.getElementById(`${prefix}-permission`)?.textContent.trim() || 'вывоз';
        const dateDay = document.getElementById(`${prefix}-date`)?.textContent || '';
        const dateMonth = document.getElementById(`${prefix}-month`)?.textContent || '';
        
        let dateYear = new Date().getFullYear().toString();
        const yearContainer = document.getElementById(`${prefix}-year-container`);
        if (yearContainer) {
            const yearText = yearContainer.textContent.replace(' г.', '').trim();
            if (yearText) {
                dateYear = yearText;
            }
        }
        
        const passData = {
            pass_number: parseInt(passNumberValue),
            presenter: presenter,
            organization: organization,
            destination: destination,
            vehicle: vehicle,
            responsible: responsible,
            tmc_name: tmcName,
            quantity: quantity,
            permission: permission,
            date_day: dateDay,
            date_month: dateMonth,
            date_year: dateYear
        };
        
        console.log(`Данные для сохранения пропуска №${passNumberValue}:`, passData);
        
        const result = await ipcRenderer.invoke('database:savePass', passData);
        console.log(`Пропуск ${passNumber} сохранен в базу данных с ID:`, result?.id);
        
        return true;
        
    } catch (error) {
        console.error(`Ошибка сохранения пропуска ${passNumber}:`, error);
        throw error;
    }
}

// Загрузка следующего номера пропуска
async function loadNextPassNumber() {
    try {
        const nextNumber = await ipcRenderer.invoke('database:getNextPassNumber');
        
        if (nextNumber !== undefined && nextNumber !== null) {
            currentPassNumber = nextNumber;
            console.log('Загружен следующий номер пропуска:', currentPassNumber);
        } else {
            currentPassNumber = 1;
            console.log('Используем номер пропуска по умолчанию:', currentPassNumber);
        }
        
        // Обновляем номера на экране
        document.getElementById('pass1-number').textContent = currentPassNumber;
        document.getElementById('pass2-number').textContent = currentPassNumber + 1;
        
    } catch (error) {
        console.error('Ошибка загрузки номера пропуска:', error);
        const savedNumber = localStorage.getItem('lastPassNumber');
        if (savedNumber) {
            currentPassNumber = parseInt(savedNumber, 10);
        } else {
            currentPassNumber = 1;
        }
        document.getElementById('pass1-number').textContent = currentPassNumber;
        document.getElementById('pass2-number').textContent = currentPassNumber + 1;
    }
}

// Установка текущей даты
function setCurrentDate() {
    const now = new Date();
    const day = now.getDate().toString().padStart(2, '0');
    const month = (now.getMonth() + 1).toString().padStart(2, '0');
    const year = now.getFullYear();
    
    // Устанавливаем дату для первого пропуска
    document.getElementById('pass1-date').textContent = day;
    document.getElementById('pass1-month').textContent = month;
    document.getElementById('pass1-year-container').textContent = year + ' г.';
    
    // Устанавливаем дату для второго пропуска
    document.getElementById('pass2-date').textContent = day;
    document.getElementById('pass2-month').textContent = month;
    document.getElementById('pass2-year-container').textContent = year + ' г.';
    
    // Загружаем сохраненный год из localStorage если есть
    const savedYear = localStorage.getItem('form_year');
    if (savedYear && savedYear.trim() !== '') {
        document.getElementById('pass1-year-container').textContent = savedYear + ' г.';
        document.getElementById('pass2-year-container').textContent = savedYear + ' г.';
    }
}

// Инициализация текстовых полей ТМЦ для обоих пропусков
function initTmcTextareas() {
    console.log('Инициализация текстовых полей ТМЦ...');
    
    // Для первого пропуска
    const tmcContent1 = document.getElementById('pass1-tmc-content');
    if (!tmcContent1) {
        console.error('Не найден контейнер pass1-tmc-content');
        return;
    }
    
    tmcContent1.innerHTML = '';
    
    const textarea1 = document.createElement('textarea');
    textarea1.className = 'tmc-textarea';
    textarea1.id = 'pass1-tmc';
    textarea1.placeholder = '';
    textarea1.style.cssText = `
        width: 100%;
        height: 30mm;
        border: 1px solid #e0e0e0;
        border-radius: 4px;
        padding: 3mm;
        font-size: 8.84pt;
        font-family: inherit;
        resize: vertical;
        box-sizing: border-box;
        background: transparent;
        transition: border-color 0.2s ease;
    `;
    
    textarea1.addEventListener('focus', () => {
        textarea1.style.borderColor = '#667eea';
        textarea1.style.boxShadow = '0 0 0 2px rgba(102, 126, 234, 0.1)';
    });
    
    textarea1.addEventListener('blur', () => {
        textarea1.style.borderColor = '#e0e0e0';
        textarea1.style.boxShadow = 'none';
        // Сохраняем в localStorage при потере фокуса
        localStorage.setItem('tmc_content', textarea1.value);
        saveFormData();
        
        // Синхронизируем второй пропуск с первым
        const textarea2 = document.getElementById('pass2-tmc');
        if (textarea2) {
            textarea2.value = textarea1.value;
        }
    });
    
    textarea1.addEventListener('input', (e) => {
        // Сохраняем в localStorage при каждом вводе
        localStorage.setItem('tmc_content', e.target.value);
        
        // Синхронизируем второй пропуск с первым
        const textarea2 = document.getElementById('pass2-tmc');
        if (textarea2) {
            textarea2.value = e.target.value;
        }
    });
    
    tmcContent1.appendChild(textarea1);
    
    // Для второго пропуска
    const tmcContent2 = document.getElementById('pass2-tmc-content');
    if (!tmcContent2) {
        console.error('Не найден контейнер pass2-tmc-content');
        return;
    }
    
    tmcContent2.innerHTML = '';
    
    const textarea2 = document.createElement('textarea');
    textarea2.className = 'tmc-textarea';
    textarea2.id = 'pass2-tmc';
    textarea2.placeholder = '';
    textarea2.style.cssText = `
        width: 100%;
        height: 30mm;
        border: 1px solid #e0e0e0;
        border-radius: 4px;
        padding: 3mm;
        font-size: 8.84pt;
        font-family: inherit;
        resize: vertical;
        box-sizing: border-box;
        background: transparent;
        transition: border-color 0.2s ease;
    `;
    
    textarea2.addEventListener('focus', () => {
        textarea2.style.borderColor = '#667eea';
        textarea2.style.boxShadow = '0 0 0 2px rgba(102, 126, 234, 0.1)';
    });
    
    textarea2.addEventListener('blur', () => {
        textarea2.style.borderColor = '#e0e0e0';
        textarea2.style.boxShadow = 'none';
        // Не синхронизируем обратно с первым пропуском
    });
    
    textarea2.addEventListener('input', (e) => {
        // Не синхронизируем обратно с первым пропуском
    });
    
    tmcContent2.appendChild(textarea2);
    
    // Загружаем сохраненное значение ТМЦ
    const savedTmc = localStorage.getItem('tmc_content');
    if (savedTmc && savedTmc.trim() !== '') {
        console.log('Загружаем сохраненное ТМЦ:', savedTmc);
        textarea1.value = savedTmc;
        textarea2.value = savedTmc;
    }
    
    // Для экрана увеличиваем размеры
    if (window.matchMedia('screen').matches) {
        textarea1.style.height = '63mm';
        textarea1.style.padding = '5.1mm';
        textarea1.style.fontSize = '11.628pt';
        
        textarea2.style.height = '63mm';
        textarea2.style.padding = '5.1mm';
        textarea2.style.fontSize = '11.628pt';
    }
    
    console.log('Текстовые поля ТМЦ инициализированы');
}

// Синхронизация второго пропуска с первым
function syncPass2WithPass1() {
    console.log('Синхронизация второго пропуска с первым...');
    
    // Предъявитель
    document.getElementById('pass2-presenter').textContent = document.getElementById('pass1-presenter').textContent;
    
    // Организация
    document.getElementById('pass2-organization').textContent = document.getElementById('pass1-organization').textContent;
    
    // Место доставки
    document.getElementById('pass2-destination').textContent = document.getElementById('pass1-destination').textContent;
    
    // Транспорт - проверяем что значение не пустое и синхронизируем
    const vehicleValue = document.getElementById('pass1-vehicle').textContent;
    console.log('Синхронизация транспорта, значение из первого пропуска:', vehicleValue);
    document.getElementById('pass2-vehicle').textContent = vehicleValue;
    
    // Ответственный
    document.getElementById('pass2-responsible').textContent = document.getElementById('pass1-responsible').textContent;
    
    // Количество
    document.getElementById('pass2-quantity').textContent = document.getElementById('pass1-quantity').textContent;
    
    // Разрешение
    document.getElementById('pass2-permission').textContent = document.getElementById('pass1-permission').textContent;
    
    // Дата
    document.getElementById('pass2-date').textContent = document.getElementById('pass1-date').textContent;
    document.getElementById('pass2-month').textContent = document.getElementById('pass1-month').textContent;
    document.getElementById('pass2-year-container').textContent = document.getElementById('pass1-year-container').textContent;
    
    // ТМЦ
    const tmc1 = document.getElementById('pass1-tmc');
    const tmc2 = document.getElementById('pass2-tmc');
    if (tmc1 && tmc2) {
        tmc2.value = tmc1.value;
    }
}

// Загрузка данных из базы
async function loadDataFromDatabase() {
    console.log('Загрузка данных из базы...');
    
    try {
        const presenters = await ipcRenderer.invoke('database:getPresenters').catch(err => {
            console.warn('Не удалось загрузить предъявителей:', err);
            return [];
        });
        
        const organizations = await ipcRenderer.invoke('database:getOrganizations').catch(err => {
            console.warn('Не удалось загрузить организации:', err);
            return [];
        });
        
        const vehicles = await ipcRenderer.invoke('database:getVehicles').catch(err => {
            console.warn('Не удалось загрузить транспорт:', err);
            return [];
        });
        
        const responsibles = await ipcRenderer.invoke('database:getResponsibles').catch(err => {
            console.warn('Не удалось загрузить ответственных:', err);
            return [];
        });
        
        window.appData = {
            presenters,
            organizations,
            vehicles,
            responsibles
        };
        
        console.log('Данные загружены:', {
            presenters: presenters.length,
            organizations: organizations.length,
            vehicles: vehicles.length,
            responsibles: responsibles.length
        });
        
    } catch (error) {
        console.error('Критическая ошибка загрузки данных:', error);
        window.appData = {
            presenters: [],
            organizations: [],
            vehicles: [],
            responsibles: []
        };
    }
}

// Загрузить сохраненные значения формы из localStorage - ИСПРАВЛЕНО (ТРАНСПОРТ НЕ ЗАГРУЖАЕТСЯ)
function loadFormData() {
    console.log('Загрузка сохраненных данных формы (кроме транспорта)...');
    
    try {
        // Предъявитель
        const savedPresenter = localStorage.getItem('form_presenter');
        if (savedPresenter && savedPresenter.trim() !== '') {
            document.getElementById('pass1-presenter').textContent = savedPresenter;
            document.getElementById('pass2-presenter').textContent = savedPresenter;
        }
        
        // Организация
        const savedOrganization = localStorage.getItem('form_organization');
        if (savedOrganization && savedOrganization.trim() !== '') {
            document.getElementById('pass1-organization').textContent = savedOrganization;
            document.getElementById('pass2-organization').textContent = savedOrganization;
        }
        
        // Место доставки
        const savedDestination = localStorage.getItem('form_destination');
        if (savedDestination && savedDestination.trim() !== '') {
            document.getElementById('pass1-destination').textContent = savedDestination;
            document.getElementById('pass2-destination').textContent = savedDestination;
        }
        
        // ТРАНСПОРТ - НЕ ЗАГРУЖАЕМ ИЗ LOCALSTORAGE, ОСТАВЛЯЕМ ПУСТЫМ
        document.getElementById('pass1-vehicle').textContent = '';
        document.getElementById('pass2-vehicle').textContent = '';
        
        // Ответственный
        const savedResponsible = localStorage.getItem('form_responsible');
        if (savedResponsible && savedResponsible.trim() !== '') {
            document.getElementById('pass1-responsible').textContent = savedResponsible;
            document.getElementById('pass2-responsible').textContent = savedResponsible;
        }
        
        // Количество
        const savedQuantity = localStorage.getItem('form_quantity');
        if (savedQuantity && savedQuantity.trim() !== '') {
            document.getElementById('pass1-quantity').textContent = savedQuantity;
            document.getElementById('pass2-quantity').textContent = savedQuantity;
        }
        
        // Разрешение
        const savedPermission = localStorage.getItem('form_permission');
        if (savedPermission && savedPermission.trim() !== '') {
            document.getElementById('pass1-permission').textContent = savedPermission;
            document.getElementById('pass2-permission').textContent = savedPermission;
        }
        
        // ТМЦ
        const savedTmc = localStorage.getItem('tmc_content');
        if (savedTmc && savedTmc.trim() !== '') {
            console.log('Загружаем ТМЦ из localStorage:', savedTmc);
            
            setTimeout(() => {
                const tmc1 = document.getElementById('pass1-tmc');
                const tmc2 = document.getElementById('pass2-tmc');
                if (tmc1) {
                    tmc1.value = savedTmc;
                    console.log('ТМЦ загружено в pass1-tmc');
                }
                if (tmc2) {
                    tmc2.value = savedTmc;
                    console.log('ТМЦ загружено в pass2-tmc');
                }
            }, 50);
        }
        
        console.log('Данные формы загружены из localStorage (транспорт пропущен)');
        
    } catch (error) {
        console.error('Ошибка загрузки данных формы:', error);
    }
}

// Сохранить значения формы в localStorage - ИСПРАВЛЕНО (ТРАНСПОРТ БОЛЬШЕ НЕ СОХРАНЯЕТСЯ)
function saveFormData() {
    console.log('Сохранение данных формы (кроме транспорта)...');
    
    try {
        // Предъявитель
        localStorage.setItem('form_presenter', document.getElementById('pass1-presenter').textContent.trim());
        
        // Организация
        localStorage.setItem('form_organization', document.getElementById('pass1-organization').textContent.trim());
        
        // Место доставки
        localStorage.setItem('form_destination', document.getElementById('pass1-destination').textContent.trim());
        
        // ТРАНСПОРТ - НЕ СОХРАНЯЕМ
        // localStorage.setItem('form_vehicle', document.getElementById('pass1-vehicle').textContent.trim());
        
        // Ответственный
        localStorage.setItem('form_responsible', document.getElementById('pass1-responsible').textContent.trim());
        
        // Количество
        localStorage.setItem('form_quantity', document.getElementById('pass1-quantity').textContent.trim());
        
        // Разрешение
        localStorage.setItem('form_permission', document.getElementById('pass1-permission').textContent.trim());
        
        // ТМЦ
        const tmc1 = document.getElementById('pass1-tmc');
        if (tmc1) {
            const tmcValue = tmc1.value.trim();
            localStorage.setItem('tmc_content', tmcValue);
            console.log('ТМЦ сохранено в localStorage:', tmcValue);
        }
        
        // Дата
        localStorage.setItem('form_date', document.getElementById('pass1-date').textContent.trim());
        localStorage.setItem('form_month', document.getElementById('pass1-month').textContent.trim());
        
        const yearText = document.getElementById('pass1-year-container').textContent.replace(' г.', '').trim();
        localStorage.setItem('form_year', yearText);
        
        console.log('Все данные формы сохранены в localStorage (транспорт пропущен)');
        
    } catch (error) {
        console.error('Ошибка сохранения данных формы:', error);
    }
}

// Очистить поле транспорта при запуске
function clearVehicleField() {
    console.log('Очистка поля транспорта при запуске');
    document.getElementById('pass1-vehicle').textContent = '';
    document.getElementById('pass2-vehicle').textContent = '';
}

// Функция для переключения между пропусками
function switchPass(passNumber) {
    console.log('Переключение на пропуск:', passNumber);
    
    // Скрываем все контейнеры
    document.getElementById('pass1-container').classList.remove('active-pass');
    document.getElementById('pass2-container').classList.remove('active-pass');
    
    // Показываем нужный
    document.getElementById(`pass${passNumber}-container`).classList.add('active-pass');
    
    // Обновляем активные классы у кнопок внутри обоих контейнеров
    const allInsideTabs = document.querySelectorAll('.pass-tab-inside');
    allInsideTabs.forEach(tab => {
        const tabPass = tab.getAttribute('data-pass');
        if (tabPass == passNumber) {
            tab.classList.add('active');
        } else {
            tab.classList.remove('active');
        }
    });
    
    activePass = passNumber;
}

// Инициализация обработчиков событий
function initEventHandlers() {
    console.log('Инициализация обработчиков событий...');
    
    // Очищаем транспорт при запуске
    clearVehicleField();
    
    // Назначаем обработчики для внутренних кнопок переключения
    const insideTabs = document.querySelectorAll('.pass-tab-inside');
    insideTabs.forEach(tab => {
        tab.addEventListener('click', function(e) {
            e.preventDefault();
            const passNumber = this.getAttribute('data-pass');
            if (passNumber) {
                switchPass(parseInt(passNumber));
            }
        });
    });
    
    // Обработчики для переключения между пропусками (старые кнопки)
    document.getElementById('pass1-tab').addEventListener('click', () => {
        switchPass(1);
    });
    
    document.getElementById('pass2-tab').addEventListener('click', () => {
        switchPass(2);
    });
    
    // Кнопка меню (три палочки) - добавляем к первому пропуску
    const menuBtn = document.createElement('button');
    menuBtn.className = 'menu-btn';
    menuBtn.innerHTML = '☰';
    menuBtn.title = 'Меню справочников';
    menuBtn.style.cssText = `
        position: absolute;
        top: 3.42mm;
        right: 3.42mm;
        background: #949494ff;
        color: white;
        border: none;
        border-radius: 3px;
        cursor: pointer;
        z-index: 10;
        padding: 2px 6px;
        font-size: 11px;
        width: 24px;
        height: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 1px 3px rgba(0,0,0,0.2);
    `;
    
    if (window.matchMedia('screen').matches) {
        menuBtn.style.top = '4.814mm';
        menuBtn.style.right = '5.814mm';
        menuBtn.style.width = '32px';
        menuBtn.style.height = '32px';
        menuBtn.style.fontSize = '14px';
    }
    
    menuBtn.addEventListener('click', () => {
        showMenu('main');
    });
    document.getElementById('pass1-container').appendChild(menuBtn);
    
    // Добавляем кнопку меню ко второму пропуску
    const menuBtn2 = menuBtn.cloneNode(true);
    menuBtn2.addEventListener('click', () => {
        showMenu('main');
    });
    document.getElementById('pass2-container').appendChild(menuBtn2);
    
    // Обработчики для полей первого пропуска
    initFieldHandlers('pass1');
    
    // Обработчики для полей второго пропуска
    initFieldHandlers('pass2');
    
    // Автосохранение при изменении полей первого пропуска
    document.addEventListener('input', (e) => {
        if (e.target.id && e.target.id.startsWith('pass1-')) {
            saveFormData();
            
            // Синхронизируем второй пропуск с первым
            syncPass2WithPass1();
        }
    });
    
    document.addEventListener('blur', (e) => {
        if (e.target.id && e.target.id.startsWith('pass1-')) {
            saveFormData();
            syncPass2WithPass1();
        }
    }, true);
    
    // Сохраняем данные при закрытии/обновлении страницы
    window.addEventListener('beforeunload', () => {
        console.log('Страница закрывается, сохраняем данные...');
        saveFormData();
    });
    
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            console.log('Страница скрыта, сохраняем данные...');
            saveFormData();
        }
    });
    
    console.log('Обработчики событий инициализированы');
}

// Инициализация обработчиков для полей конкретного пропуска
function initFieldHandlers(passId) {
    // Предъявитель
    const presenterField = document.getElementById(`${passId}-presenter`);
    presenterField.style.cursor = 'pointer';
    presenterField.title = 'Нажмите для выбора из списка предъявителей';
    presenterField.addEventListener('click', (e) => {
        e.stopPropagation();
        showDropdown(e.target, 'presenter', `#${passId}-presenter`);
    });
    
    // Организация
    const organizationField = document.getElementById(`${passId}-organization`);
    organizationField.style.cursor = 'pointer';
    organizationField.title = 'Нажмите для выбора из списка организаций';
    organizationField.addEventListener('click', (e) => {
        e.stopPropagation();
        showDropdown(e.target, 'organization', `#${passId}-organization`);
    });
    
    // Место доставки
    const destinationField = document.getElementById(`${passId}-destination`);
    destinationField.style.cursor = 'pointer';
    destinationField.title = 'Нажмите для выбора из списка организаций';
    destinationField.addEventListener('click', (e) => {
        e.stopPropagation();
        showDropdown(e.target, 'organization', `#${passId}-destination`);
    });
    
    // Транспорт
    const vehicleField = document.getElementById(`${passId}-vehicle`);
    vehicleField.style.cursor = 'pointer';
    
    // Для второго пропуска добавляем возможность очистки по двойному клику
    if (passId === 'pass2') {
        vehicleField.title = 'Нажмите для выбора из списка транспорта, двойной клик - очистить поле';
        vehicleField.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            vehicleField.textContent = '';
            console.log('Поле транспорта на втором пропуске очищено');
        });
    } else {
        vehicleField.title = 'Нажмите для выбора из списка транспорта';
    }
    
    vehicleField.addEventListener('click', (e) => {
        e.stopPropagation();
        showDropdown(e.target, 'vehicle', `#${passId}-vehicle`);
    });
    
    // Ответственный
    const responsibleField = document.getElementById(`${passId}-responsible`);
    responsibleField.style.cursor = 'pointer';
    responsibleField.title = 'Нажмите для выбора из списка ответственных';
    responsibleField.addEventListener('click', (e) => {
        e.stopPropagation();
        showDropdown(e.target, 'responsible', `#${passId}-responsible`);
    });
    
    // Количество мест
    const quantityField = document.getElementById(`${passId}-quantity`);
    quantityField.contentEditable = true;
    quantityField.title = 'Нажмите для редактирования';
    quantityField.style.cursor = 'text';
    quantityField.addEventListener('blur', () => {
        if (!quantityField.textContent.trim()) {
            quantityField.textContent = '';
        }
        if (passId === 'pass1') {
            document.getElementById('pass2-quantity').textContent = quantityField.textContent;
            saveFormData();
        }
    });
    
    // Дата (день)
    const dateField = document.getElementById(`${passId}-date`);
    dateField.contentEditable = true;
    dateField.title = 'Нажмите для редактирования дня';
    dateField.style.cursor = 'text';
    dateField.addEventListener('blur', () => {
        let value = dateField.textContent.trim();
        const day = parseInt(value);
        if (isNaN(day) || day < 1 || day > 31) {
            const now = new Date();
            value = now.getDate().toString().padStart(2, '0');
        } else {
            value = value.padStart(2, '0');
        }
        dateField.textContent = value;
        
        if (passId === 'pass1') {
            document.getElementById('pass2-date').textContent = value;
            saveFormData();
        }
    });
    
    // Месяц
    const monthField = document.getElementById(`${passId}-month`);
    monthField.contentEditable = true;
    monthField.title = 'Нажмите для редактирования месяца';
    monthField.style.cursor = 'text';
    monthField.addEventListener('blur', () => {
        let value = monthField.textContent.trim();
        const month = parseInt(value);
        if (isNaN(month) || month < 1 || month > 12) {
            const now = new Date();
            value = (now.getMonth() + 1).toString().padStart(2, '0');
        } else {
            value = value.padStart(2, '0');
        }
        monthField.textContent = value;
        
        if (passId === 'pass1') {
            document.getElementById('pass2-month').textContent = value;
            saveFormData();
        }
    });
    
    // Год
    const yearContainer = document.getElementById(`${passId}-year-container`);
    yearContainer.contentEditable = true;
    yearContainer.title = 'Нажмите для редактирования года';
    yearContainer.style.cursor = 'text';
    yearContainer.addEventListener('blur', () => {
        let value = yearContainer.textContent.replace(' г.', '').trim();
        const year = parseInt(value);
        const currentYear = new Date().getFullYear();
        
        if (isNaN(year) || year < 2000 || year > 2100) {
            value = currentYear.toString();
        } else {
            value = year.toString();
        }
        
        yearContainer.textContent = value + ' г.';
        
        if (passId === 'pass1') {
            document.getElementById('pass2-year-container').textContent = value + ' г.';
            saveFormData();
        }
    });
    
    // Разрешение
    const permissionSpan = document.getElementById(`${passId}-permission`);
    permissionSpan.style.cursor = 'pointer';
    permissionSpan.title = 'Нажмите для выбора разрешения';
    permissionSpan.addEventListener('click', function(e) {
        e.stopPropagation();
        showPermissionDropdown(this, passId);
    });
}

// Показать выпадающий список для разрешений
function showPermissionDropdown(element, passId) {
    console.log('Показываем dropdown для разрешений, пропуск:', passId);
    
    const oldDropdown = document.querySelector('.dropdown-list');
    if (oldDropdown) oldDropdown.remove();
    
    const permissions = ['внос', 'вынос', 'ввоз', 'вывоз'];
    
    const rect = element.getBoundingClientRect();
    const dropdown = document.createElement('div');
    dropdown.className = 'dropdown-list';
    
    dropdown.style.cssText = `
        position: fixed;
        top: ${rect.bottom - 40}px;
        left: ${rect.left - 40}px;
        width: 120px;
        background: white;
        border: 1px solid #e0e0e0;
        border-radius: 8px;
        box-shadow: 0 10px 40px rgba(0,0,0,0.1);
        z-index: 1000;
        overflow: hidden;
    `;
    
    permissions.forEach(permission => {
        const div = document.createElement('div');
        div.style.cssText = `
            padding: 5px 16px;
            cursor: pointer;
            border-bottom: 1px solid #f5f5f5;
            font-size: 14px;
            text-align: center;
            transition: all 0.2s ease;
            color: #333;
        `;
        
        div.addEventListener('mouseenter', () => {
            div.style.background = '#f8f9ff';
            div.style.color = '#667eea';
        });
        
        div.addEventListener('mouseleave', () => {
            div.style.background = 'white';
            div.style.color = '#333';
        });
        
        div.textContent = permission;
        div.addEventListener('click', () => {
            console.log('Выбрано разрешение:', permission);
            
            element.textContent = permission;
            
            // Если это первый пропуск, синхронизируем со вторым
            if (passId === 'pass1') {
                document.getElementById('pass2-permission').textContent = permission;
                saveFormData();
            }
            
            dropdown.remove();
        });
        
        dropdown.appendChild(div);
    });
    
    document.body.appendChild(dropdown);
    
    setTimeout(() => {
        const closeHandler = (e) => {
            if (!dropdown.contains(e.target) && e.target !== element) {
                dropdown.remove();
                document.removeEventListener('click', closeHandler);
            }
        };
        document.addEventListener('click', closeHandler);
    }, 0);
}

// Показать выпадающий список для полей формы
function showDropdown(element, type, selector) {
    console.log('Показываем dropdown для типа:', type, 'селектор:', selector);
    
    const oldDropdown = document.querySelector('.dropdown-list');
    if (oldDropdown) oldDropdown.remove();
    
    const items = getItemsByType(type);
    if (items.length === 0) {
        showMenu('main');
        return;
    }
    
    const rect = element.getBoundingClientRect();
    const dropdown = document.createElement('div');
    dropdown.className = 'dropdown-list';
    
    const itemHeight = 45;
    const maxDropdownHeight = 300;
    const dropdownHeight = Math.min(items.length * itemHeight, maxDropdownHeight);
    
    let topPosition;
    const windowHeight = window.innerHeight;
    
    if (type === 'responsible') {
        const desiredTop = rect.top + rect.height/2 - dropdownHeight/2;
        if (desiredTop < 0) {
            topPosition = '0px';
        } else if (desiredTop + dropdownHeight > windowHeight) {
            topPosition = `${windowHeight - dropdownHeight}px`;
        } else {
            topPosition = `${desiredTop}px`;
        }
    } else {
        if (rect.bottom + dropdownHeight > windowHeight) {
            topPosition = `${rect.top - dropdownHeight}px`;
        } else {
            topPosition = `${rect.bottom - 1}px`;
        }
    }
    
    dropdown.style.cssText = `
        position: fixed;
        top: ${topPosition};
        left: ${rect.left}px;
        width: ${Math.max(rect.width, 300)}px;
        max-height: ${maxDropdownHeight}px;
        height: ${dropdownHeight}px;
        overflow-y: auto;
        background: white;
        border: 1px solid #e0e0e0;
        border-radius: 8px;
        box-shadow: 0 10px 40px rgba(0,0,0,0.1);
        z-index: 1000;
    `;
    
    items.forEach(item => {
        const div = document.createElement('div');
        div.style.cssText = `
            padding: 12px 16px;
            cursor: pointer;
            border-bottom: 1px solid #f5f5f5;
            font-size: 14px;
            transition: all 0.2s ease;
            color: #333;
        `;
        
        div.addEventListener('mouseenter', () => {
            div.style.background = '#f2f2f2ff';
            div.style.color = '#151617ff';
        });
        
        div.addEventListener('mouseleave', () => {
            div.style.background = 'white';
            div.style.color = '#333';
        });
        
        let text = '';
        let displayText = '';
        switch(type) {
            case 'presenter':
                text = item.name;
                displayText = item.name;
                break;
            case 'organization':
                text = item.name;
                displayText = item.name;
                break;
            case 'vehicle':
                text = `${item.brand} ${item.number}`;
                displayText = `${item.brand} ${item.number}`;
                break;
            case 'responsible':
                text = `${item.position} ${item.name}`;
                displayText = `${item.position} ${item.name}`;
                break;
        }
        
        div.textContent = displayText;
        div.addEventListener('click', () => {
            console.log('Выбран элемент:', text, 'для типа:', type);
            
            const targetElement = document.querySelector(selector);
            if (targetElement) {
                // Убеждаемся, что значение устанавливается правильно
                targetElement.textContent = displayText;
                console.log('Установлено значение в поле:', displayText);
                
                // Определяем, какой это пропуск и синхронизируем если нужно
                if (selector.includes('pass1')) {
                    const pass2Selector = selector.replace('pass1', 'pass2');
                    const pass2Element = document.querySelector(pass2Selector);
                    if (pass2Element) {
                        pass2Element.textContent = displayText;
                        console.log('Синхронизировано со вторым пропуском:', displayText);
                    }
                    saveFormData();
                }
            }
            
            dropdown.remove();
        });
        
        dropdown.appendChild(div);
    });
    
    document.body.appendChild(dropdown);
    
    setTimeout(() => {
        const closeHandler = (e) => {
            if (!dropdown.contains(e.target) && e.target !== element) {
                dropdown.remove();
                document.removeEventListener('click', closeHandler);
            }
        };
        document.addEventListener('click', closeHandler);
    }, 0);
}

// Получить элементы по типу
function getItemsByType(type) {
    if (!window.appData) {
        console.warn('appData не загружен');
        return [];
    }
    
    const data = window.appData;
    
    switch(type) {
        case 'presenter':
            return data.presenters || [];
        case 'organization':
            return data.organizations || [];
        case 'vehicle':
            return data.vehicles || [];
        case 'responsible':
            return data.responsibles || [];
        default:
            return [];
    }
}

// Сохранить текущий пропуск
async function saveCurrentPass(passNumber) {
    console.log(`Сохранение пропуска №${passNumber}...`);
    
    try {
        const prefix = `pass${passNumber}`;
        
        const presenter = document.getElementById(`${prefix}-presenter`)?.textContent || '';
        const organization = document.getElementById(`${prefix}-organization`)?.textContent || '';
        const destination = document.getElementById(`${prefix}-destination`)?.textContent || '';
        const vehicle = document.getElementById(`${prefix}-vehicle`)?.textContent || '';
        const responsible = document.getElementById(`${prefix}-responsible`)?.textContent || '';
        const tmcTextarea = document.getElementById(`${prefix}-tmc`);
        const tmcName = tmcTextarea ? tmcTextarea.value : '';
        const quantity = document.getElementById(`${prefix}-quantity`)?.textContent || '';
        const permission = document.getElementById(`${prefix}-permission`)?.textContent.trim() || 'вывоз';
        const dateDay = document.getElementById(`${prefix}-date`)?.textContent || '';
        const dateMonth = document.getElementById(`${prefix}-month`)?.textContent || '';
        
        let dateYear = new Date().getFullYear().toString();
        const yearContainer = document.getElementById(`${prefix}-year-container`);
        if (yearContainer) {
            const yearText = yearContainer.textContent.replace(' г.', '').trim();
            if (yearText) {
                dateYear = yearText;
            }
        }
        
        let passNumberValue;
        if (passNumber === 1) {
            passNumberValue = currentPassNumber;
        } else {
            passNumberValue = currentPassNumber + 1;
        }
        
        const passData = {
            pass_number: passNumberValue,
            presenter: presenter,
            organization: organization,
            destination: destination,
            vehicle: vehicle,
            responsible: responsible,
            tmc_name: tmcName,
            quantity: quantity,
            permission: permission,
            date_day: dateDay,
            date_month: dateMonth,
            date_year: dateYear
        };
        
        console.log(`Данные для сохранения пропуска №${passNumberValue}:`, passData);
        
        const result = await ipcRenderer.invoke('database:savePass', passData);
        console.log(`Пропуск ${passNumber} сохранен в базу данных с ID:`, result?.id);
        
        return true;
        
    } catch (error) {
        console.error(`Ошибка сохранения пропуска ${passNumber}:`, error);
        throw error;
    }
}

// ================== ИСПРАВЛЕННЫЕ ФУНКЦИИ ДЛЯ МОДАЛЬНЫХ ОКОН ==================

// Показать меню справочников
function showMenu(type) {
    console.log('Показываем меню:', type);
    
    // Проверяем, есть ли уже модальное окно
    const existingModal = document.querySelector('.modal');
    if (existingModal) {
        // Если окно уже есть, обновляем содержимое без изменения фона
        updateModalContent(type);
    } else {
        // Создаем новое модальное окно
        createModalWithContent(type);
    }
}

// Создать модальное окно с контентом
function createModalWithContent(type) {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0,0,0,0.4);
        backdrop-filter: blur(2px);
        z-index: 1000;
        display: flex !important;
        justify-content: center;
        align-items: center;
    `;
    
    // Устанавливаем контент в зависимости от типа
    modal.innerHTML = getModalContent(type);
    
    document.body.appendChild(modal);
    
    // Добавляем обработчик для закрытия при клике на фон
    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            closeModal();
        }
    });
    
    // Инициализируем обработчики в зависимости от типа
    setTimeout(() => {
        initModalHandlers(type);
    }, 10);
    
    modalHistory.push(type);
}

// Обновить содержимое модального окна (БЕЗ изменения фона)
function updateModalContent(type) {
    const modal = document.querySelector('.modal');
    if (!modal) return;
    
    // Сохраняем текущее содержимое для плавной замены
    const oldContent = modal.querySelector('.modal-content');
    if (oldContent) {
        // Плавно скрываем старый контент
        oldContent.style.opacity = '0';
        oldContent.style.transform = 'scale(0.95)';
        
        setTimeout(() => {
            // Заменяем контент
            modal.innerHTML = getModalContent(type);
            
            // Инициализируем обработчики
            initModalHandlers(type);
            
            // Плавно показываем новый контент
            const newContent = modal.querySelector('.modal-content');
            if (newContent) {
                newContent.style.opacity = '1';
                newContent.style.transform = 'scale(1)';
            }
        }, 50);
    } else {
        // Если нет старого контента, просто заменяем
        modal.innerHTML = getModalContent(type);
        initModalHandlers(type);
    }
    
    modalHistory.push(type);
}

// Получить контент для модального окна
function getModalContent(type) {
    if (type === 'main') {
        return `
            <div class="modal-content" style="
                background: white;
                padding: 20px;
                border-radius: 8px;
                width: 300px;
                box-shadow: 0 10px 30px rgba(0,0,0,0.15);
                border: 1px solid #e0e0e0;
                opacity: 1;
                transform: scale(1);
                transition: opacity 0.1s ease-out, transform 0.1s ease-out;
                margin: 0 !important;
            ">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
                    <h3 style="margin: 0; font-size: 16px; color: #333; font-weight: 500;">Справочники</h3>
                    <button class="close-modal-btn" style="
                        background: none;
                        border: none;
                        font-size: 20px;
                        cursor: pointer;
                        color: #666;
                        padding: 5px;
                        border-radius: 50%;
                        width: 32px;
                        height: 32px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        transition: all 0.2s ease;
                    ">×</button>
                </div>
                
                <div style="display: flex; flex-direction: column; gap: 8px;">
                    <button class="menu-option" data-type="presenters" style="
                        padding: 12px 16px;
                        background: white;
                        color: #333;
                        border: 1px solid #e0e0e0;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                        text-align: left;
                        transition: all 0.2s ease;
                    ">Предъявители</button>
                    
                    <button class="menu-option" data-type="organizations" style="
                        padding: 12px 16px;
                        background: white;
                        color: #333;
                        border: 1px solid #e0e0e0;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                        text-align: left;
                        transition: all 0.2s ease;
                    ">Организации</button>
                    
                    <button class="menu-option" data-type="vehicles" style="
                        padding: 12px 16px;
                        background: white;
                        color: #333;
                        border: 1px solid #e0e0e0;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                        text-align: left;
                        transition: all 0.2s ease;
                    ">Транспорт</button>
                    
                    <button class="menu-option" data-type="responsibles" style="
                        padding: 12px 16px;
                        background: white;
                        color: #333;
                        border: 1px solid #e0e0e0;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                        text-align: left;
                        transition: all 0.2s ease;
                    ">Ответственные за ТМЦ</button>
                    
                    <button class="menu-option" data-type="history" style="
                        padding: 12px 16px;
                        background: white;
                        color: #333;
                        border: 1px solid #e0e0e0;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                        text-align: left;
                        transition: all 0.2s ease;
                        margin-top: 8px;
                    ">История пропусков</button>
                    
                    <button class="close-modal-btn" style="
                        padding: 12px 16px;
                        background: #f8f9fa;
                        color: #666;
                        border: 1px solid #e0e0e0;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                        margin-top: 8px;
                        transition: all 0.2s ease;
                    ">Закрыть</button>
                </div>
            </div>
        `;
    } else if (type === 'history') {
        return getHistoryModalContent();
    } else {
        return getDictionaryModalContent(type);
    }
}

// Получить контент для модального окна истории
function getHistoryModalContent() {
    return `
        <div class="modal-content" style="
            background: white;
            padding: 20px;
            border-radius: 8px;
            width: calc(100% - 40px);
            max-height: 80vh;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            box-shadow: 0 10px 30px rgba(0,0,0,0.15);
            border: 1px solid #e0e0e0;
            opacity: 1;
            transform: scale(1);
            transition: opacity 0.1s ease-out, transform 0.1s ease-out;
        ">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-shrink: 0;">
                <div style="font-size: 16px; font-weight: 500; color: #333;">История пропусков</div>
                <div style="display: flex; gap: 10px;">
                    <button class="refresh-history-btn" style="
                        background: none;
                        border: 1px solid #e0e0e0;
                        border-radius: 4px;
                        padding: 5px 10px;
                        cursor: pointer;
                        color: #666;
                        font-size: 13px;
                        transition: all 0.2s ease;
                    ">🔄 Обновить</button>
                    <button class="back-to-menu-btn" style="
                        background: none;
                        border: none;
                        width: 32px;
                        height: 32px;
                        border-radius: 50%;
                        cursor: pointer;
                        color: #666;
                        font-size: 18px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        transition: all 0.2s ease;
                    ">←</button>
                </div>
            </div>
            
            <div style="margin-bottom: 15px; flex-shrink: 0;">
                <input type="text" id="history-search" class="search-input" placeholder="Поиск по номеру, предъявителю, организации..." style="
                    width: 100%;
                    padding: 10px 14px;
                    border: 1px solid #e0e0e0;
                    border-radius: 6px;
                    font-size: 14px;
                    outline: none;
                    transition: all 0.2s ease;
                    margin-bottom: 15px;
                    box-sizing: border-box;
                ">
            </div>
            
            <div id="history-list" style="
                flex: 1;
                overflow-y: auto;
                overflow-x: hidden;
                border: 1px solid #f0f0f0;
                border-radius: 6px;
                min-height: 300px;
                max-height: 500px;
                width: 100%;
                padding: 0;
                margin: 0;
            ">
                <div class="history-loading" style="padding: 40px; text-align: center; color: #999; font-size: 14px;">Загрузка истории...</div>
            </div>
        </div>
    `;
}

// Получить контент для модального окна справочника
function getDictionaryModalContent(type) {
    const dictType = {
        'presenters': 'Предъявители',
        'organizations': 'Организации', 
        'vehicles': 'Транспорт',
        'responsibles': 'Ответственные за ТМЦ'
    };
    
    return `
        <div class="modal-content" style="
            background: white;
            padding: 20px;
            border-radius: 8px;
            width: calc(100% - 40px);
            max-height: 80vh;
            overflow: hidden;
            display: flex;
            flex-direction: column;
            box-shadow: 0 10px 30px rgba(0,0,0,0.15);
            border: 1px solid #e0e0e0;
            opacity: 1;
            transform: scale(1);
            transition: opacity 0.1s ease-out, transform 0.1s ease-out;
        ">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-shrink: 0;">
                <div style="font-size: 16px; font-weight: 500; color: #333;">${dictType[type]}</div>
                <button class="back-to-menu-btn" style="
                    background: none;
                    border: none;
                    width: 32px;
                    height: 32px;
                    border-radius: 50%;
                    cursor: pointer;
                    color: #666;
                    font-size: 18px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    transition: all 0.2s ease;
                ">←</button>
            </div>
            
            <div style="margin-bottom: 20px; flex-shrink: 0;">
                <div style="display: flex; gap: 10px; margin-bottom: 10px;">
                    <input type="text" id="dict-input" placeholder="${getPlaceholderForType(type)}" style="
                        flex: 1;
                        padding: 10px 14px;
                        border: 1px solid #e0e0e0;
                        border-radius: 6px;
                        font-size: 14px;
                        outline: none;
                        transition: all 0.2s ease;
                    ">
                    <button id="add-dict-item-btn" style="
                        padding: 10px 20px;
                        background: #667eea;
                        color: white;
                        border: none;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                        font-weight: 500;
                        white-space: nowrap;
                        transition: all 0.2s ease;
                    ">Добавить</button>
                    <button id="update-dict-item-btn" style="
                        padding: 10px 20px;
                        background: #43e97b;
                        color: white;
                        border: none;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                        font-weight: 500;
                        white-space: nowrap;
                        transition: all 0.2s ease;
                        display: none;
                    ">Изменить</button>
                </div>
                <div style="font-size: 12px; color: #666; padding-left: 4px;">
                    ${getHintForType(type)}
                </div>
            </div>
            
            <div id="dict-list" style="
                flex: 1;
                overflow-y: auto;
                border: 1px solid #f0f0f0;
                border-radius: 6px;
                min-height: 200px;
            "></div>
        </div>
    `;
}

// Получить placeholder для типа справочника
function getPlaceholderForType(type) {
    switch(type) {
        case 'presenters':
            return 'ФИО предъявителя';
        case 'organizations':
            return 'Название организации';
        case 'vehicles':
            return 'Марка, гос.номер';
        case 'responsibles':
            return 'Должность, ФИО';
        default:
            return 'Введите значение';
    }
}

// Получить подсказку для типа справочника
function getHintForType(type) {
    switch(type) {
        case 'presenters':
            return '';
        case 'organizations':
            return '';
        case 'vehicles':
            return '';
        case 'responsibles':
            return '';
        default:
            return '';
    }
}

// Инициализировать обработчики для модального окна
function initModalHandlers(type) {
    if (type === 'main') {
        // Обработчики для главного меню
        document.querySelectorAll('.menu-option').forEach(btn => {
            btn.addEventListener('mouseenter', (e) => {
                e.target.style.background = '#f8f9ff';
                e.target.style.borderColor = '#667eea';
                e.target.style.color = '#667eea';
                e.target.style.transform = 'translateX(1px)';
            });
            
            btn.addEventListener('mouseleave', (e) => {
                e.target.style.background = 'white';
                e.target.style.borderColor = '#e0e0e0';
                e.target.style.color = '#333';
                e.target.style.transform = 'translateX(0)';
            });
            
            btn.addEventListener('click', (e) => {
                const dictType = e.target.getAttribute('data-type');
                if (dictType === 'history') {
                    updateModalContent('history');
                    loadHistoryItems();
                } else if (dictType) {
                    currentDictionary = dictType;
                    updateModalContent(dictType);
                    loadDictionaryItems(dictType);
                }
            });
        });
        
        // Обработчики для кнопок закрытия
        document.querySelectorAll('.close-modal-btn').forEach(btn => {
            btn.addEventListener('mouseenter', (e) => {
                e.target.style.background = '#f5f5f5';
            });
            
            btn.addEventListener('mouseleave', (e) => {
                e.target.style.background = e.target.textContent === 'Закрыть' ? '#f8f9fa' : 'none';
            });
            
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                closeModal();
            });
        });
        
    } else if (type === 'history') {
        // Обработчики для истории
        const refreshBtn = document.querySelector('.refresh-history-btn');
        if (refreshBtn) {
            refreshBtn.addEventListener('mouseenter', () => {
                refreshBtn.style.background = '#f5f5f5';
                refreshBtn.style.borderColor = '#667eea';
            });
            
            refreshBtn.addEventListener('mouseleave', () => {
                refreshBtn.style.background = 'none';
                refreshBtn.style.borderColor = '#e0e0e0';
            });
            
            refreshBtn.addEventListener('click', () => loadHistoryItems());
        }
        
        const backBtn = document.querySelector('.back-to-menu-btn');
        if (backBtn) {
            backBtn.addEventListener('mouseenter', (e) => {
                e.target.style.background = '#f5f5f5';
            });
            
            backBtn.addEventListener('mouseleave', (e) => {
                e.target.style.background = 'none';
            });
            
            backBtn.addEventListener('click', () => {
                updateModalContent('main');
            });
        }
        
        const searchInput = document.getElementById('history-search');
        if (searchInput) {
            searchInput.addEventListener('focus', () => {
                searchInput.style.borderColor = '#667eea';
                searchInput.style.boxShadow = '0 0 0 2px rgba(102, 126, 234, 0.1)';
            });
            
            searchInput.addEventListener('blur', () => {
                searchInput.style.borderColor = '#e0e0e0';
                searchInput.style.boxShadow = 'none';
            });
            
            searchInput.addEventListener('input', (e) => {
                filterHistoryItems(e.target.value);
            });
        }
        
        // Загружаем историю
        loadHistoryItems();
        
    } else {
        // Обработчики для справочников
        const input = document.getElementById('dict-input');
        const addBtn = document.getElementById('add-dict-item-btn');
        const updateBtn = document.getElementById('update-dict-item-btn');
        const backBtn = document.querySelector('.back-to-menu-btn');
        
        if (input) {
            input.addEventListener('focus', () => {
                input.style.borderColor = '#667eea';
                input.style.boxShadow = '0 0 0 2px rgba(102, 126, 234, 0.1)';
            });
            
            input.addEventListener('blur', () => {
                input.style.borderColor = '#e0e0e0';
                input.style.boxShadow = 'none';
            });
            
            input.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    if (editItemId) {
                        updateDictionaryItem();
                    } else {
                        addDictionaryItem();
                    }
                }
            });
        }
        
        if (addBtn) {
            addBtn.addEventListener('mouseenter', () => {
                addBtn.style.background = '#5a6fd8';
                addBtn.style.transform = 'translateY(-1px)';
            });
            
            addBtn.addEventListener('mouseleave', () => {
                addBtn.style.background = '#667eea';
                addBtn.style.transform = 'translateY(0)';
            });
            
            addBtn.addEventListener('click', addDictionaryItem);
        }
        
        if (updateBtn) {
            updateBtn.addEventListener('mouseenter', () => {
                updateBtn.style.background = '#3bd46f';
                updateBtn.style.transform = 'translateY(-1px)';
            });
            
            updateBtn.addEventListener('mouseleave', () => {
                updateBtn.style.background = '#43e97b';
                updateBtn.style.transform = 'translateY(0)';
            });
            
            updateBtn.addEventListener('click', updateDictionaryItem);
        }
        
        if (backBtn) {
            backBtn.addEventListener('mouseenter', (e) => {
                e.target.style.background = '#f5f5f5';
            });
            
            backBtn.addEventListener('mouseleave', (e) => {
                e.target.style.background = 'none';
            });
            
            backBtn.addEventListener('click', () => {
                editItemId = null;
                updateModalContent('main');
            });
        }
        
        // Загружаем элементы справочника
        loadDictionaryItems(type);
    }
}

// Показать модальное окно истории пропусков
async function showHistoryModal() {
    console.log('Показываем историю пропусков');
    
    const modal = document.querySelector('.modal');
    if (modal) {
        updateModalContent('history');
    } else {
        createModalWithContent('history');
    }
    
    setTimeout(() => {
        loadHistoryItems();
    }, 50);
}

// Загрузить элементы истории
async function loadHistoryItems() {
    const list = document.getElementById('history-list');
    if (!list) return;
    
    list.innerHTML = '<div class="history-loading">Загрузка истории...</div>';
    
    try {
        const passes = await ipcRenderer.invoke('database:getRecentPasses', 50);
        console.log('Загружено пропусков:', passes.length);
        
        if (passes.length === 0) {
            list.innerHTML = '<div class="history-empty">История пропусков пуста</div>';
            return;
        }
        
        window.allHistoryItems = passes;
        displayHistoryItems(passes);
        
    } catch (error) {
        console.error('Ошибка загрузки истории:', error);
        list.innerHTML = '<div class="history-empty">Ошибка загрузки истории</div>';
    }
}

// Отобразить элементы истории
function displayHistoryItems(items) {
    const list = document.getElementById('history-list');
    if (!list) return;
    
    list.innerHTML = '';
    
    items.forEach(pass => {
        const div = document.createElement('div');
        div.className = 'history-item';
        div.setAttribute('data-pass-id', pass.id);
        
        // Форматируем дату
        const passDate = pass.date_day && pass.date_month ? 
            `${pass.date_day}.${pass.date_month}.${pass.date_year}` : 'Дата не указана';
        
        // Формируем информацию
        const info = [];
        if (pass.presenter) info.push(pass.presenter);
        if (pass.organization) info.push(pass.organization);
        if (pass.tmc_name) {
            const shortTmc = pass.tmc_name.length > 30 ? 
                pass.tmc_name.substring(0, 30) + '...' : pass.tmc_name;
            info.push(shortTmc);
        }
        
        div.innerHTML = `
            <div class="history-item-number">№${pass.pass_number}</div>
            <div class="history-item-info">${info.join(' • ') || 'Нет данных'}</div>
            <div class="history-item-date">${passDate}</div>
        `;
        
        div.addEventListener('mouseenter', () => {
            div.style.background = '#f8f9ff';
        });
        
        div.addEventListener('mouseleave', () => {
            div.style.background = 'white';
        });
        
        div.addEventListener('click', () => {
            loadPassFromHistory(pass.id);
        });
        
        list.appendChild(div);
    });
}

// Фильтровать элементы истории
function filterHistoryItems(searchText) {
    if (!window.allHistoryItems) return;
    
    searchText = searchText.toLowerCase().trim();
    
    if (!searchText) {
        displayHistoryItems(window.allHistoryItems);
        return;
    }
    
    const filtered = window.allHistoryItems.filter(pass => {
        return (
            pass.pass_number.toString().includes(searchText) ||
            (pass.presenter && pass.presenter.toLowerCase().includes(searchText)) ||
            (pass.organization && pass.organization.toLowerCase().includes(searchText)) ||
            (pass.tmc_name && pass.tmc_name.toLowerCase().includes(searchText)) ||
            (pass.responsible && pass.responsible.toLowerCase().includes(searchText)) ||
            (pass.vehicle && pass.vehicle.toLowerCase().includes(searchText))
        );
    });
    
    displayHistoryItems(filtered);
}

// Загрузить пропуск из истории
async function loadPassFromHistory(passId) {
    console.log('Загрузка пропуска из истории, ID:', passId);
    
    try {
        const pass = await ipcRenderer.invoke('database:getPassById', passId);
        console.log('Загружен пропуск:', pass);
        
        if (!pass) {
            alert('Пропуск не найден');
            return;
        }
        
        // Загружаем данные в первый пропуск (кроме номера и даты)
        document.getElementById('pass1-presenter').textContent = pass.presenter || '';
        document.getElementById('pass1-organization').textContent = pass.organization || '';
        document.getElementById('pass1-destination').textContent = pass.destination || '';
        document.getElementById('pass1-vehicle').textContent = pass.vehicle || '';
        document.getElementById('pass1-responsible').textContent = pass.responsible || '';
        document.getElementById('pass1-quantity').textContent = pass.quantity || '';
        document.getElementById('pass1-permission').textContent = pass.permission || 'вывоз';
        
        const tmc1 = document.getElementById('pass1-tmc');
        if (tmc1) {
            tmc1.value = pass.tmc_name || '';
        }
        
        // НЕ ЗАГРУЖАЕМ ДАТУ И НОМЕР - оставляем текущие
        
        // Синхронизируем со вторым пропуском
        syncPass2WithPass1();
        
        // Сохраняем в localStorage
        saveFormData();
        
        // Закрываем модальное окно
        closeModal();
        
        console.log('Пропуск загружен успешно');
        
    } catch (error) {
        console.error('Ошибка загрузки пропуска из истории:', error);
        alert('Ошибка загрузки пропуска: ' + error.message);
    }
}

// Создать модальное окно (старая функция, оставляем для совместимости)
function createModal(content) {
    // Удаляем существующее модальное окно если есть
    const existingModal = document.querySelector('.modal');
    if (existingModal) {
        existingModal.remove();
    }
    
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0,0,0,0.4);
        backdrop-filter: blur(2px);
        z-index: 1000;
        display: flex !important;
        justify-content: center;
        align-items: center;
    `;
    
    modal.innerHTML = content;
    document.body.appendChild(modal);
    
    // Добавляем обработчик для закрытия при клике на фон
    modal.addEventListener('click', function(e) {
        if (e.target === modal) {
            closeModal();
        }
    });
    
    return modal;
}

// Закрыть модальное окно
function closeModal() {
    const modal = document.querySelector('.modal');
    if (modal) {
        // Плавно скрываем контент
        const modalContent = modal.querySelector('.modal-content');
        if (modalContent) {
            modalContent.style.opacity = '0';
            modalContent.style.transform = 'scale(0.95)';
        }
        
        // Удаляем модальное окно после анимации
        setTimeout(() => {
            if (modal.parentNode) {
                modal.parentNode.removeChild(modal);
            }
        }, 100);
    }
    modalHistory = [];
    editItemId = null;
}

// Показать справочник
window.showDictionary = async function(type) {
    console.log('Показываем справочник:', type);
    currentDictionary = type;
    editItemId = null;
    
    const modal = document.querySelector('.modal');
    if (modal) {
        updateModalContent(type);
    } else {
        createModalWithContent(type);
    }
}

// Загрузить элементы справочника
window.loadDictionaryItems = async function(type) {
    const list = document.getElementById('dict-list');
    if (!list) return;
    
    list.innerHTML = '<div style="padding: 20px; text-align: center; color: #999; font-size: 14px;">Загрузка...</div>';
    
    try {
        let items = [];
        switch(type) {
            case 'presenters':
                items = await ipcRenderer.invoke('database:getPresenters');
                break;
            case 'organizations':
                items = await ipcRenderer.invoke('database:getOrganizations');
                break;
            case 'vehicles':
                items = await ipcRenderer.invoke('database:getVehicles');
                break;
            case 'responsibles':
                items = await ipcRenderer.invoke('database:getResponsibles');
                break;
        }
        
        console.log('Загружено элементов:', items.length, 'для типа:', type);
        
        if (items.length === 0) {
            list.innerHTML = '<div style="padding: 20px; text-align: center; color: #999; font-size: 14px;">Нет данных</div>';
            return;
        }
        
        list.innerHTML = '';
        items.forEach((item, index) => {
            const div = document.createElement('div');
            div.style.cssText = `
                padding: 4px 8px;
                border-bottom: 1px solid #f5f5f5;
                display: flex;
                justify-content: space-between;
                align-items: flex-start;
                transition: all 0.2s ease;
                background: ${index % 2 === 0 ? '#fafafa' : 'white'};
                min-height: 32px;
            `;
            
            div.addEventListener('mouseenter', () => {
                div.style.background = '#f8f9ff';
            });
            
            div.addEventListener('mouseleave', () => {
                div.style.background = index % 2 === 0 ? '#fafafa' : 'white';
            });
            
            let text = '';
            let displayText = '';
            switch(type) {
                case 'presenters':
                    text = item.name;
                    displayText = item.name;
                    break;
                case 'organizations':
                    text = item.name;
                    displayText = item.name;
                    break;
                case 'vehicles':
                    text = `${item.brand} ${item.number}`;
                    displayText = `${item.brand} ${item.number}`;
                    break;
                case 'responsibles':
                    text = `${item.position} ${item.name}`;
                    displayText = `${item.position} ${item.name}`;
                    break;
            }
            
            div.innerHTML = `
                <div style="
                    flex: 1; 
                    font-size: 14px; 
                    color: #333; 
                    line-height: 1.3;
                    padding: 2px 5px 2px 0;
                    text-align: left;
                    word-wrap: break-word;
                    word-break: break-word;
                    overflow-wrap: break-word;
                    white-space: normal;
                    min-height: 24px;
                    max-width: calc(100% - 60px);
                    box-sizing: border-box;
                ">
                    ${displayText}
                </div>
                <div style="
                    display: flex;
                    gap: 4px;
                    width: 50px;
                    flex-shrink: 0;
                    align-items: center;
                    justify-content: flex-end;
                    margin-left: auto;
                ">
                    <button class="edit-dict-item-btn" data-id="${item.id}" data-text="${text.replace(/"/g, '&quot;')}" style="
                        width: 22px;
                        height: 22px;
                        background: white;
                        color: #667eea;
                        border: 1px solid #667eea;
                        border-radius: 3px;
                        cursor: pointer;
                        font-size: 12px;
                        transition: all 0.2s ease;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        padding: 0;
                        flex-shrink: 0;
                    " title="Изменить">✎</button>
                    <button class="delete-dict-item-btn" data-id="${item.id}" style="
                        width: 22px;
                        height: 22px;
                        background: white;
                        color: #f56565;
                        border: 1px solid #f56565;
                        border-radius: 3px;
                        cursor: pointer;
                        font-size: 12px;
                        transition: all 0.2s ease;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        padding: 0;
                        flex-shrink: 0;
                    " title="Удалить">×</button>
                </div>
            `;
            
            list.appendChild(div);
        });
        
        setTimeout(() => {
            document.querySelectorAll('.edit-dict-item-btn').forEach(btn => {
                btn.addEventListener('mouseenter', (e) => {
                    e.target.style.background = '#667eea';
                    e.target.style.color = 'white';
                });
                
                btn.addEventListener('mouseleave', (e) => {
                    e.target.style.background = 'white';
                    e.target.style.color = '#667eea';
                });
                
                btn.addEventListener('click', (e) => {
                    const id = parseInt(e.target.getAttribute('data-id'));
                    const text = e.target.getAttribute('data-text');
                    editDictionaryItem(id, text);
                });
            });
            
            document.querySelectorAll('.delete-dict-item-btn').forEach(btn => {
                btn.addEventListener('mouseenter', (e) => {
                    e.target.style.background = '#f56565';
                    e.target.style.color = 'white';
                });
                
                btn.addEventListener('mouseleave', (e) => {
                    e.target.style.background = 'white';
                    e.target.style.color = '#f56565';
                });
                
                btn.addEventListener('click', (e) => {
                    const id = parseInt(e.target.getAttribute('data-id'));
                    deleteDictionaryItem(id);
                });
            });
        }, 0);
        
    } catch (error) {
        console.error('Ошибка загрузки справочника:', error);
        list.innerHTML = '<div style="padding: 20px; text-align: center; color: #f56565; font-size: 14px;">Ошибка загрузки</div>';
    }
}

// Добавить элемент в справочник
window.addDictionaryItem = async function() {
    const input = document.getElementById('dict-input');
    const value = input.value.trim();
    
    if (!value) {
        input.style.borderColor = '#f56565';
        input.style.boxShadow = '0 0 0 2px rgba(245, 101, 101, 0.1)';
        setTimeout(() => {
            input.style.borderColor = '#e0e0e0';
            input.style.boxShadow = 'none';
        }, 1000);
        return;
    }
    
    try {
        console.log('Добавление элемента:', value, 'в справочник:', currentDictionary);
        
        let result;
        switch(currentDictionary) {
            case 'presenters':
                result = await ipcRenderer.invoke('database:addPresenter', value);
                break;
            case 'organizations':
                result = await ipcRenderer.invoke('database:addOrganization', value);
                break;
            case 'vehicles':
                const parts = value.split(',');
                if (parts.length < 2) {
                    alert('Введите марку и гос.номер через запятую (например: ГАЗель, А123БВ)');
                    return;
                }
                result = await ipcRenderer.invoke('database:addVehicle', {
                    brand: parts[0].trim(),
                    number: parts.slice(1).join(',').trim()
                });
                break;
            case 'responsibles':
                const respParts = value.split(',');
                if (respParts.length < 2) {
                    alert('Введите должность и ФИО через запятую (например: Начальник, Иванов И.И.)');
                    return;
                }
                result = await ipcRenderer.invoke('database:addResponsible', {
                    position: respParts[0].trim(),
                    name: respParts.slice(1).join(',').trim()
                });
                break;
        }
        
        console.log('Элемент добавлен:', result);
        input.value = '';
        input.focus();
        
        // Плавная анимация успешного добавления
        input.style.borderColor = '#43e97b';
        input.style.boxShadow = '0 0 0 2px rgba(67, 233, 123, 0.1)';
        setTimeout(() => {
            input.style.borderColor = '#e0e0e0';
            input.style.boxShadow = 'none';
        }, 1000);
        
        await loadDictionaryItems(currentDictionary);
        await loadDataFromDatabase();
        
    } catch (error) {
        console.error('Ошибка добавления:', error);
        alert('Ошибка добавления: ' + error.message);
    }
}

// Редактировать элемент справочника
window.editDictionaryItem = async function(id, text = '') {
    console.log('Редактирование элемента ID:', id, 'из справочника:', currentDictionary);
    
    editItemId = id;
    const input = document.getElementById('dict-input');
    const addBtn = document.getElementById('add-dict-item-btn');
    const updateBtn = document.getElementById('update-dict-item-btn');
    
    if (text) {
        input.value = text;
    } else {
        try {
            let item;
            const data = window.appData || {};
            
            switch(currentDictionary) {
                case 'presenters':
                    item = (data.presenters || []).find(p => p.id === id);
                    if (item) input.value = item.name;
                    break;
                case 'organizations':
                    item = (data.organizations || []).find(o => o.id === id);
                    if (item) input.value = item.name;
                    break;
                case 'vehicles':
                    item = (data.vehicles || []).find(v => v.id === id);
                    if (item) input.value = `${item.brand}, ${item.number}`;
                    break;
                case 'responsibles':
                    item = (data.responsibles || []).find(r => r.id === id);
                    if (item) input.value = `${item.position}, ${item.name}`;
                    break;
            }
        } catch (error) {
            console.error('Ошибка редактирования:', error);
            alert('Ошибка при редактировании');
            return;
        }
    }
    
    addBtn.style.display = 'none';
    updateBtn.style.display = 'block';
    input.focus();
    input.select();
}

// Обновить элемент справочника
window.updateDictionaryItem = async function() {
    const input = document.getElementById('dict-input');
    const value = input.value.trim();
    
    if (!value || !editItemId) {
        input.style.borderColor = '#f56565';
        input.style.boxShadow = '0 0 0 2px rgba(245, 101, 101, 0.1)';
        setTimeout(() => {
            input.style.borderColor = '#e0e0e0';
            input.style.boxShadow = 'none';
        }, 1000);
        return;
    }
    
    try {
        console.log('Обновление элемента ID:', editItemId, 'значение:', value);
        
        switch(currentDictionary) {
            case 'presenters':
                await ipcRenderer.invoke('database:updatePresenter', editItemId, value);
                break;
            case 'organizations':
                await ipcRenderer.invoke('database:updateOrganization', editItemId, value);
                break;
            case 'vehicles':
                const parts = value.split(',');
                if (parts.length < 2) {
                    alert('Введите марку и гос.номер через запятую');
                    return;
                }
                await ipcRenderer.invoke('database:updateVehicle', editItemId, {
                    brand: parts[0].trim(),
                    number: parts.slice(1).join(',').trim()
                });
                break;
            case 'responsibles':
                const respParts = value.split(',');
                if (respParts.length < 2) {
                    alert('Введите должность и ФИО через запятую');
                    return;
                }
                await ipcRenderer.invoke('database:updateResponsible', editItemId, {
                    position: respParts[0].trim(),
                    name: respParts.slice(1).join(',').trim()
                });
                break;
        }
        
        console.log('Элемент обновлен');
        input.value = '';
        editItemId = null;
        
        const addBtn = document.getElementById('add-dict-item-btn');
        const updateBtn = document.getElementById('update-dict-item-btn');
        addBtn.style.display = 'block';
        updateBtn.style.display = 'none';
        
        // Плавная анимация успешного обновления
        input.style.borderColor = '#43e97b';
        input.style.boxShadow = '0 0 0 2px rgba(67, 233, 123, 0.1)';
        setTimeout(() => {
            input.style.borderColor = '#e0e0e0';
            input.style.boxShadow = 'none';
        }, 1000);
        
        await loadDictionaryItems(currentDictionary);
        await loadDataFromDatabase();
        
    } catch (error) {
        console.error('Ошибка обновления:', error);
        alert('Ошибка обновления: ' + error.message);
    }
}

// Удалить элемент справочника
window.deleteDictionaryItem = async function(id) {
    if (!confirm('Удалить запись?')) return;
    
    try {
        console.log('Удаление элемента ID:', id, 'из справочника:', currentDictionary);
        
        switch(currentDictionary) {
            case 'presenters':
                await ipcRenderer.invoke('database:deletePresenter', id);
                break;
            case 'organizations':
                await ipcRenderer.invoke('database:deleteOrganization', id);
                break;
            case 'vehicles':
                await ipcRenderer.invoke('database:deleteVehicle', id);
                break;
            case 'responsibles':
                await ipcRenderer.invoke('database:deleteResponsible', id);
                break;
        }
        
        console.log('Элемент удален');
        await loadDictionaryItems(currentDictionary);
        await loadDataFromDatabase();
        
    } catch (error) {
        console.error('Ошибка удаления:', error);
        alert('Ошибка удаления: ' + error.message);
    }
}