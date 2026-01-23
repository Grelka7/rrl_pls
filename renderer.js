// Добавить глобальные стили для модальных окон
const style = document.createElement('style');
style.textContent = `
    .modal-content {
        max-width: calc(100% - 5px) !important;
        max-height: calc(100vh - 60px) !important;
        margin: auto !important;
        box-sizing: border-box !important;
    }
    
    /* Стили для табов форм */
    .forms-tabs {
        display: flex;
        gap: 5px;
        position: absolute;
        top: 3.42mm;
        right: 28mm;
        z-index: 10;
    }
    
    .form-tab {
        width: 24px;
        height: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #949494ff;
        color: white;
        border: none;
        border-radius: 3px;
        cursor: pointer;
        font-size: 11px;
        font-weight: bold;
        box-shadow: 0 1px 3px rgba(0,0,0,0.2);
        transition: all 0.2s ease;
    }
    
    .form-tab:hover {
        background: #808080ff;
    }
    
    .form-tab.active {
        background: #667eea;
    }
    
    /* Для экрана увеличиваем размеры */
    @media screen {
        .forms-tabs {
            top: 5.814mm;
            right: 38mm;
        }
        
        .form-tab {
            width: 32px;
            height: 32px;
            font-size: 14px;
        }
    }
`;
document.head.appendChild(style);

const { ipcRenderer } = require('electron');
let currentDictionary = '';
let editItemId = null;
let currentPassNumber = 1;
let modalHistory = [];

// Хранение данных для двух форм
let formsData = {
    form1: {
        id: 'form1',
        active: true,
        savedData: {},
        passNumber: null
    },
    form2: {
        id: 'form2',
        active: false,
        savedData: {},
        passNumber: null
    }
};

// Инициализация при загрузке
document.addEventListener('DOMContentLoaded', async () => {
    console.log('DOM загружен, инициализируем...'); 
    try {
        // Ждем инициализации базы данных
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Загружаем следующий номер пропуска из базы данных
        await loadNextPassNumber();
        
        // Создаем табы для переключения между формами
        createFormTabs();
        
        // Устанавливаем текущую дату (но сначала загружаем сохраненные значения)
        setCurrentDate();
        
        // Загружаем данные из базы
        await loadDataFromDatabase();
        
        // Загружаем сохраненные значения формы из localStorage
        loadFormData();
        
        // Инициализируем обработчики событий
        initEventHandlers();
        
        console.log('Инициализация завершена успешно');
    } catch (error) {
        console.error('Ошибка инициализации:', error);
        alert('Ошибка инициализации базы данных. Пожалуйста, перезагрузите приложение.');
    }
});

// Создание табов для переключения между формами
function createFormTabs() {
    const formsTabs = document.createElement('div');
    formsTabs.className = 'forms-tabs';
    
    const tab1 = document.createElement('button');
    tab1.className = 'form-tab active';
    tab1.textContent = '1';
    tab1.title = 'Форма 1';
    tab1.addEventListener('click', () => switchForm('form1'));
    
    const tab2 = document.createElement('button');
    tab2.className = 'form-tab';
    tab2.textContent = '2';
    tab2.title = 'Форма 2';
    tab2.addEventListener('click', () => switchForm('form2'));
    
    formsTabs.appendChild(tab1);
    formsTabs.appendChild(tab2);
    
    document.querySelector('.pass-container').appendChild(formsTabs);
}

// Переключение между формами
function switchForm(formId) {
    if (!formsData[formId]) return;
    
    // Сохраняем текущую активную форму
    saveCurrentFormData();
    
    // Обновляем состояние табов
    document.querySelectorAll('.form-tab').forEach(tab => {
        tab.classList.remove('active');
    });
    document.querySelector(`.form-tab:nth-child(${formId === 'form1' ? 1 : 2})`).classList.add('active');
    
    // Обновляем активную форму
    formsData.form1.active = (formId === 'form1');
    formsData.form2.active = (formId === 'form2');
    
    // Загружаем данные выбранной формы
    loadFormDataToUI(formId);
}

// Сохранение данных текущей активной формы
function saveCurrentFormData() {
    const activeForm = formsData.form1.active ? 'form1' : 'form2';
    console.log('Сохранение данных для формы:', activeForm);
    
    const formData = {
        // Предъявитель
        presenter: document.querySelector('.presenter-field .field-value')?.textContent.trim() || '',
        
        // Организация
        organization: document.querySelector('.organization-field .field-value')?.textContent.trim() || '',
        
        // Место доставки
        destination: document.querySelector('.destination-field .field-value')?.textContent.trim() || '',
        
        // Транспорт
        vehicleField: document.querySelector('.pass-top .pass-field:nth-child(5) .field-value') || 
                     document.querySelector('[data-field-id="vehicle-field"]'),
        vehicle: document.querySelector('.pass-top .pass-field:nth-child(5) .field-value')?.textContent.trim() || '',
        
        // Ответственный за ТМЦ
        responsible: document.querySelector('.pass-bottom .pass-field:nth-child(2) .field-value')?.textContent.trim() || '',
        
        // Количество мест
        quantity: document.querySelector('.pass-bottom .pass-field:first-child .field-value')?.textContent.trim() || '',
        
        // Разрешение
        permissionSpan: document.querySelector('.pass-bottom .pass-field:nth-child(3) .pass-field-content span'),
        permission: document.querySelector('.pass-bottom .pass-field:nth-child(3) .pass-field-content span')?.textContent.trim() || 'вывоз',
        
        // ТМЦ
        tmcTextarea: document.querySelector('.tmc-textarea'),
        tmc: document.querySelector('.tmc-textarea')?.value.trim() || '',
        
        // Дата
        dateDay: document.querySelector('.date-value')?.textContent.trim() || '',
        dateMonth: document.querySelector('.month-value')?.textContent.trim() || '',
        
        // Год
        dateYear: (() => {
            const dateParts = document.querySelectorAll('.date-part');
            if (dateParts.length >= 3) {
                return dateParts[2].textContent.replace(' г.', '').trim();
            }
            return new Date().getFullYear().toString();
        })()
    };
    
    formsData[activeForm].savedData = formData;
    
    // Также сохраняем в localStorage для восстановления
    localStorage.setItem(`form_${activeForm}_data`, JSON.stringify(formData));
}

// Загрузка данных формы в UI
function loadFormDataToUI(formId) {
    const formData = formsData[formId].savedData;
    
    // Восстанавливаем номер пропуска для этой формы
    const passNumberElement = document.querySelector('.pass-number');
    if (formsData[formId].passNumber) {
        passNumberElement.textContent = formsData[formId].passNumber;
    }
    
    // Предъявитель
    const presenterField = document.querySelector('.presenter-field .field-value');
    if (presenterField) presenterField.textContent = formData.presenter || '';
    
    // Организация
    const organizationField = document.querySelector('.organization-field .field-value');
    if (organizationField) organizationField.textContent = formData.organization || '';
    
    // Место доставки
    const destinationField = document.querySelector('.destination-field .field-value');
    if (destinationField) destinationField.textContent = formData.destination || '';
    
    // Транспорт
    const vehicleField = document.querySelector('.pass-top .pass-field:nth-child(5) .field-value');
    if (vehicleField) vehicleField.textContent = formData.vehicle || '';
    
    // Ответственный за ТМЦ
    const responsibleField = document.querySelector('.pass-bottom .pass-field:nth-child(2) .field-value');
    if (responsibleField) responsibleField.textContent = formData.responsible || '';
    
    // Количество мест
    const quantityField = document.querySelector('.pass-bottom .pass-field:first-child .field-value');
    if (quantityField) quantityField.textContent = formData.quantity || '';
    
    // Разрешение
    const permissionField = document.querySelector('.pass-bottom .pass-field:nth-child(3) .pass-field-content');
    if (permissionField && formData.permission) {
        permissionField.innerHTML = `Разрешён <span style="margin: 0 10mm;">${formData.permission}</span>`;
        
        // Восстанавливаем обработчик клика
        const span = permissionField.querySelector('span');
        if (span) {
            span.style.cursor = 'pointer';
            span.title = 'Нажмите для выбора разрешения';
            span.addEventListener('click', (e) => {
                showPermissionDropdown(e.target);
            });
        }
    }
    
    // ТМЦ
    const tmcTextarea = document.querySelector('.tmc-textarea');
    if (tmcTextarea) {
        tmcTextarea.value = formData.tmc || '';
    }
    
    // Дата
    const dateValue = document.querySelector('.date-value');
    if (dateValue && formData.dateDay) {
        dateValue.textContent = formData.dateDay;
    }
    
    const monthValue = document.querySelector('.month-value');
    if (monthValue && formData.dateMonth) {
        monthValue.textContent = formData.dateMonth;
    }
    
    // Год
    const dateParts = document.querySelectorAll('.date-part');
    if (dateParts.length >= 3 && formData.dateYear) {
        dateParts[2].textContent = formData.dateYear + ' г.';
    }
    
    console.log('Данные формы', formId, 'загружены в UI');
}

// Загрузка следующего номера пропуска
async function loadNextPassNumber() {
    try {
        // Получаем следующий номер из базы данных
        const nextNumber = await ipcRenderer.invoke('database:getNextPassNumber');
        
        if (nextNumber !== undefined && nextNumber !== null) {
            currentPassNumber = nextNumber;
            console.log('Загружен следующий номер пропуска:', currentPassNumber);
        } else {
            // Если база пустая, начинаем с 1 как указано в настройках
            currentPassNumber = 1;
            console.log('Используем номер пропуска по умолчанию:', currentPassNumber);
        }
        
        // Устанавливаем номер для первой формы
        formsData.form1.passNumber = currentPassNumber;
        formsData.form2.passNumber = currentPassNumber + 1;
        
        // Обновляем номер на экране (для активной формы)
        document.querySelector('.pass-number').textContent = currentPassNumber;
        
    } catch (error) {
        console.error('Ошибка загрузки номера пропуска:', error);
        // Пробуем загрузить из localStorage как запасной вариант
        const savedNumber = localStorage.getItem('lastPassNumber');
        if (savedNumber) {
            currentPassNumber = parseInt(savedNumber, 10);
            console.log('Загружен номер из localStorage:', currentPassNumber);
        } else {
            currentPassNumber = 1;
            console.log('Используем номер по умолчанию:', currentPassNumber);
        }
        
        // Устанавливаем номера для форм
        formsData.form1.passNumber = currentPassNumber;
        formsData.form2.passNumber = currentPassNumber + 1;
        
        document.querySelector('.pass-number').textContent = currentPassNumber;
    }
}

// Установка текущей даты
function setCurrentDate() {
    const now = new Date();
    
    // Устанавливаем день и месяц (как было раньше - только системное время)
    document.querySelector('.date-value').textContent = now.getDate().toString().padStart(2, '0');
    document.querySelector('.month-value').textContent = (now.getMonth() + 1).toString().padStart(2, '0');
    
    // Устанавливаем год - находим элемент с годом
    const dateParts = document.querySelectorAll('.date-part');
    
    if (dateParts.length >= 3) {
        // Ищем элемент с годом (третья часть)
        const yearElement = dateParts[2];
        
        // Проверяем, есть ли сохраненный год в localStorage
        const savedYear = localStorage.getItem('form_year');
        if (savedYear && savedYear.trim() !== '') {
            // Используем сохраненный год
            yearElement.textContent = savedYear + ' г.';
            console.log('Год загружен из localStorage:', savedYear);
        } else {
            // Используем системный год
            const currentYear = now.getFullYear();
            yearElement.textContent = currentYear + ' г.';
            console.log('Год установлен из системного времени:', currentYear);
        }
    } else {
        // Если структура HTML другая, пытаемся найти год другим способом
        const dateField = document.querySelector('.date-field');
        if (dateField) {
            const yearElements = dateField.querySelectorAll('div');
            yearElements.forEach(element => {
                if (element.textContent.includes('2025')) {
                    // Заменяем 2025 на текущий год
                    const currentYear = now.getFullYear();
                    element.textContent = element.textContent.replace('2025', currentYear.toString());
                    console.log('Год заменен с 2025 на:', currentYear);
                }
            });
        }
    }
}

// Загрузка данных из базы
async function loadDataFromDatabase() {
    console.log('Загрузка данных из базы...');
    
    try {
        // Загружаем все справочники с обработкой ошибок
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
        
        // Сохраняем данные для использования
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

// Загрузить сохраненные значения формы из localStorage
function loadFormData() {
    console.log('Загрузка сохраненных данных формы...');
    
    try {
        // Загружаем сохраненные данные для обеих форм
        const form1Data = localStorage.getItem('form_form1_data');
        const form2Data = localStorage.getItem('form_form2_data');
        
        if (form1Data) {
            formsData.form1.savedData = JSON.parse(form1Data);
            console.log('Данные формы 1 загружены из localStorage');
        }
        
        if (form2Data) {
            formsData.form2.savedData = JSON.parse(form2Data);
            console.log('Данные формы 2 загружены из localStorage');
        }
        
        // Загружаем текущую активную форму в UI
        const activeForm = formsData.form1.active ? 'form1' : 'form2';
        loadFormDataToUI(activeForm);
        
    } catch (error) {
        console.error('Ошибка загрузки данных формы:', error);
    }
}

// Сохранить значения формы в localStorage
function saveFormData() {
    console.log('Сохранение данных формы...');
    
    try {
        // Сохраняем данные текущей активной формы
        saveCurrentFormData();
        
        console.log('Данные формы сохранены в localStorage');
    } catch (error) {
        console.error('Ошибка сохранения данных формы:', error);
    }
}

// Инициализация обработчиков событий
function initEventHandlers() {
    console.log('Инициализация обработчиков событий...');
    
    // Кнопка меню (три палочки)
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

    // Для экрана увеличиваем размеры
    if (window.matchMedia('screen').matches) {
        menuBtn.style.top = '5.814mm';
        menuBtn.style.right = '5.814mm';
        menuBtn.style.width = '32px';
        menuBtn.style.height = '32px';
        menuBtn.style.fontSize = '14px';
    }
    
    menuBtn.addEventListener('click', () => {
        showMenu('main');
    });
    document.querySelector('.pass-container').appendChild(menuBtn);
    
    // Находим ВСЕ поля с классом field-value и добавляем обработчики
    const allFieldValues = document.querySelectorAll('.field-value');
    
    allFieldValues.forEach(field => {
        // Определяем тип поля по его родительскому контейнеру
        const parentField = field.closest('.pass-field');
        
        if (parentField) {
            if (parentField.classList.contains('presenter-field')) {
                // Предъявитель
                field.addEventListener('click', (e) => {
                    showDropdown(e.target, 'presenter', '.presenter-field .field-value');
                });
                field.style.cursor = 'pointer';
                field.title = 'Нажмите для выбора из списка предъявителей';
            }
            else if (parentField.classList.contains('organization-field')) {
                // Организация
                field.addEventListener('click', (e) => {
                    showDropdown(e.target, 'organization', '.organization-field .field-value');
                });
                field.style.cursor = 'pointer';
                field.title = 'Нажмите для выбора из списка организаций';
            }
            else if (parentField.classList.contains('destination-field')) {
                // Место доставки
                field.addEventListener('click', (e) => {
                    showDropdown(e.target, 'organization', '.destination-field .field-value');
                });
                field.style.cursor = 'pointer';
                field.title = 'Нажмите для выбора из списка организаций';
            }
            else if (parentField.querySelector('.field-label') && 
                     parentField.querySelector('.field-label').textContent.includes('Марка, гос. номер ТС')) {
                // Транспорт - находим по тексту метки
                field.addEventListener('click', (e) => {
                    showDropdown(e.target, 'vehicle', getSelectorForElement(field));
                });
                field.style.cursor = 'pointer';
                field.title = 'Нажмите для выбора из списка транспорта';
            }
            else if (parentField.querySelector('.field-label') && 
                     parentField.querySelector('.field-label').textContent.includes('Подпись ответственного')) {
                // Ответственный за ТМЦ
                field.addEventListener('click', (e) => {
                    showDropdown(e.target, 'responsible', '.pass-bottom .pass-field:nth-child(2) .field-value');
                });
                field.style.cursor = 'pointer';
                field.title = 'Нажмите для выбора из списка ответственных';
            }
        }
    });
    
    // Функция для получения селектора элемента
    function getSelectorForElement(element) {
        if (!element.hasAttribute('data-field-id')) {
            element.setAttribute('data-field-id', 'vehicle-field');
        }
        return '[data-field-id="vehicle-field"]';
    }
    
    // Обработчик для количества мест
    const quantityField = document.querySelector('.pass-bottom .pass-field:first-child .field-value');
    if (quantityField) {
        // Если поле пустое, устанавливаем значение по умолчанию
        if (!quantityField.textContent || quantityField.textContent.trim() === '') {
            quantityField.textContent = '';
        }
        
        quantityField.contentEditable = true;
        quantityField.title = 'Нажмите для редактирования';
        quantityField.style.cursor = 'text';
        quantityField.addEventListener('blur', () => {
            updateQuantity(quantityField);
            saveFormData(); // Сохраняем при изменении
        });
        quantityField.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                quantityField.blur();
            }
        });
    }
    
    // Обработчик для даты (день, месяц, год)
    const dateValue = document.querySelector('.date-value');
    const monthValue = document.querySelector('.month-value');
    
    if (dateValue) {
        dateValue.contentEditable = true;
        dateValue.title = 'Нажмите для редактирования дня';
        dateValue.style.cursor = 'text';
        dateValue.addEventListener('blur', () => {
            updateDateDay(dateValue);
            saveFormData(); // Сохраняем при изменении
        });
    }
    
    if (monthValue) {
        monthValue.contentEditable = true;
        monthValue.title = 'Нажмите для редактирования месяца';
        monthValue.style.cursor = 'text';
        monthValue.addEventListener('blur', () => {
            updateDateMonth(monthValue);
            saveFormData(); // Сохраняем при изменении
        });
    }
    
    // Обработчик для года (последняя часть даты)
    const dateParts = document.querySelectorAll('.date-part');
    if (dateParts.length >= 3) {
        const yearPart = dateParts[2];
        yearPart.contentEditable = true;
        yearPart.title = 'Нажмите для редактирования года';
        yearPart.style.cursor = 'text';
        yearPart.addEventListener('blur', () => {
            updateDateYear(yearPart);
            saveFormData(); // Сохраняем при изменении
        });
    }
    
    // Обработчик для "Разрешен" поля (выбор внос/вынос/ввоз/вывоз)
    const permissionField = document.querySelector('.pass-bottom .pass-field:nth-child(3) .pass-field-content');
    if (permissionField) {
        // Ищем существующий спан или используем сам элемент
        let permissionText = permissionField.querySelector('span');
        if (!permissionText) {
            permissionText = permissionField;
            // Если нет спан, создаем структуру по умолчанию
            if (!permissionField.textContent.includes('Разрешён')) {
                permissionField.innerHTML = 'Разрешён <span style="margin: 0 10mm;">вывоз</span>';
                permissionText = permissionField.querySelector('span');
            }
        }
        
        if (permissionText) {
            permissionText.style.cursor = 'pointer';
            permissionText.title = 'Нажмите для выбора разрешения';
            permissionText.addEventListener('click', (e) => {
                showPermissionDropdown(e.target);
            });
        }
    }
    
    // Обработчик для печати
    const printBtn = document.querySelector('.print-header-btn');
    if (printBtn) {
        printBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            console.log('Начало процесса печати...');
            
            try {
                // 1. Сохраняем данные текущей активной формы
                saveCurrentFormData();
                
                // 2. Определяем, какие формы нужно печатать
                const formsToPrint = [];
                const form1HasData = Object.values(formsData.form1.savedData).some(value => value && value.toString().trim() !== '');
                const form2HasData = Object.values(formsData.form2.savedData).some(value => value && value.toString().trim() !== '');
                
                if (form1HasData) {
                    formsToPrint.push('form1');
                }
                if (form2HasData) {
                    formsToPrint.push('form2');
                }
                
                if (formsToPrint.length === 0) {
                    alert('Нет данных для печати. Заполните хотя бы одну форму.');
                    return;
                }
                
                console.log('Будут напечатаны формы:', formsToPrint);
                
                // 3. Сохраняем все пропуска и обновляем номера
                let lastPassNumber = currentPassNumber;
                
                for (const formId of formsToPrint) {
                    const formData = formsData[formId];
                    
                    // Если у формы нет номера пропуска, назначаем его
                    if (!formData.passNumber) {
                        formData.passNumber = lastPassNumber;
                        lastPassNumber++;
                    }
                    
                    // Сохраняем пропуск в базу данных
                    await savePassToDatabase(formId, formData);
                    
                    console.log(`Пропуск формы ${formId} сохранен с номером:`, formData.passNumber);
                }
                
                // 4. Обновляем основной номер пропуска для следующих раз
                const nextNumber = lastPassNumber;
                console.log('Следующий номер пропуска будет:', nextNumber);
                
                // 5. Обновляем номер в базе данных
                await ipcRenderer.invoke('database:updatePassNumber', nextNumber - 1);
                
                // 6. Обновляем номера на экране
                currentPassNumber = nextNumber;
                formsData.form1.passNumber = nextNumber;
                formsData.form2.passNumber = nextNumber + 1;
                
                // Обновляем номер на экране для активной формы
                const activeForm = formsData.form1.active ? 'form1' : 'form2';
                document.querySelector('.pass-number').textContent = formsData[activeForm].passNumber;
                
                // 7. Сохраняем номер пропуска в localStorage
                localStorage.setItem('lastPassNumber', currentPassNumber);
                
                // 8. Выполняем печать
                console.log('Запуск печати...');
                window.print();
                
                console.log('Процесс печати завершен успешно. Напечатано форм:', formsToPrint.length);
                
            } catch (error) {
                console.error('Ошибка при печати:', error);
                alert('Ошибка при печати: ' + error.message);
            }
        });
    }
    
    // Для ТМЦ создаем текстовое поле
    const tmcField = document.querySelector('.tmc-field');
    if (tmcField) {
        // Находим контейнер для контента ТМЦ
        const tmcContent = tmcField.querySelector('.tmc-content') || tmcField;
        
        // Удаляем существующее содержимое
        tmcContent.innerHTML = '';
        
        // Создаем текстовое поле
        const textarea = document.createElement('textarea');
        textarea.className = 'tmc-textarea';
        textarea.placeholder = '';
        textarea.style.cssText = `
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
        
        textarea.addEventListener('focus', () => {
            textarea.style.borderColor = '#667eea';
            textarea.style.boxShadow = '0 0 0 2px rgba(102, 126, 234, 0.1)';
        });
        
        textarea.addEventListener('blur', () => {
            textarea.style.borderColor = '#e0e0e0';
            textarea.style.boxShadow = 'none';
            saveFormData(); // Сохраняем при изменении
        });
        
        // Для экрана увеличиваем размеры
        if (window.matchMedia('screen').matches) {
            textarea.style.height = '63mm';
            textarea.style.padding = '5.1mm';
            textarea.style.fontSize = '11.628pt';
        }
        
        // Загружаем сохраненное значение для активной формы
        const activeForm = formsData.form1.active ? 'form1' : 'form2';
        if (formsData[activeForm].savedData.tmc) {
            textarea.value = formsData[activeForm].savedData.tmc;
        } else {
            textarea.value = '';
        }
        
        textarea.addEventListener('input', (e) => {
            // Сохраняем в данные формы
            const activeForm = formsData.form1.active ? 'form1' : 'form2';
            formsData[activeForm].savedData.tmc = e.target.value;
            saveFormData();
        });
        
        tmcContent.appendChild(textarea);
    }
    
    // Автосохранение при изменении полей
    document.addEventListener('input', (e) => {
        if (e.target.classList.contains('field-value') || 
            e.target.classList.contains('date-value') || 
            e.target.classList.contains('month-value')) {
            saveFormData();
        }
    });
    
    console.log('Обработчики событий инициализированы');
}

// Сохранение пропуска в базу данных
async function savePassToDatabase(formId, formData) {
    const data = formData.savedData;
    
    const passData = {
        pass_number: formData.passNumber,
        presenter: data.presenter || '',
        organization: data.organization || '',
        destination: data.destination || '',
        vehicle: data.vehicle || '',
        responsible: data.responsible || '',
        tmc_name: data.tmc || '',
        quantity: data.quantity || '',
        permission: data.permission || 'вывоз',
        date_day: data.dateDay || '',
        date_month: data.dateMonth || '',
        date_year: data.dateYear || new Date().getFullYear().toString()
    };
    
    console.log(`Сохранение пропуска формы ${formId} №${formData.passNumber}:`, passData);
    
    const result = await ipcRenderer.invoke('database:savePass', passData);
    console.log(`Пропуск формы ${formId} сохранен в базу данных с ID:`, result?.id);
    
    return result;
}

// Показать выпадающий список для разрешений
function showPermissionDropdown(element) {
    console.log('Показываем dropdown для разрешений');
    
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
            dropdown.remove();
            
            // Сохраняем выбор разрешения
            const activeForm = formsData.form1.active ? 'form1' : 'form2';
            formsData[activeForm].savedData.permission = permission;
            saveFormData();
            
            // Обновляем структуру поля разрешения
            const permissionField = document.querySelector('.pass-bottom .pass-field:nth-child(3) .pass-field-content');
            if (permissionField) {
                permissionField.innerHTML = `Разрешён <span style="margin: 0 10mm;">${permission}</span>`;
                
                const span = permissionField.querySelector('span');
                if (span) {
                    span.style.cursor = 'pointer';
                    span.title = 'Нажмите для выбора разрешения';
                    span.addEventListener('click', (e) => {
                        showPermissionDropdown(e.target);
                    });
                }
            }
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
    
    // Вычисляем высоту dropdown в зависимости от количества элементов
    const itemHeight = 45;
    const maxDropdownHeight = 300;
    const dropdownHeight = Math.min(items.length * itemHeight, maxDropdownHeight);
    
    // Определяем позицию сверху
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
            
            let targetElement;
            if (selector.includes('data-field-id')) {
                targetElement = document.querySelector(selector);
            } else {
                targetElement = document.querySelector(selector);
            }
            
            if (targetElement) {
                targetElement.textContent = displayText;
                
                // Сохраняем выбор в данные формы
                const activeForm = formsData.form1.active ? 'form1' : 'form2';
                const fieldType = getFieldTypeFromSelector(selector);
                if (fieldType) {
                    formsData[activeForm].savedData[fieldType] = displayText;
                }
                saveFormData();
            } else {
                console.error('Не удалось найти элемент с селектором:', selector);
                element.textContent = displayText;
                
                // Сохраняем выбор в данные формы
                const activeForm = formsData.form1.active ? 'form1' : 'form2';
                const fieldType = getFieldTypeFromSelector(selector);
                if (fieldType) {
                    formsData[activeForm].savedData[fieldType] = displayText;
                }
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

// Определить тип поля по селектору
function getFieldTypeFromSelector(selector) {
    if (selector.includes('presenter')) return 'presenter';
    if (selector.includes('organization')) return 'organization';
    if (selector.includes('destination')) return 'destination';
    if (selector.includes('vehicle-field')) return 'vehicle';
    if (selector.includes('responsible')) return 'responsible';
    return null;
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

// Обновить количество
function updateQuantity(element) {
    const value = element.textContent.trim();
    if (!value) {
        element.textContent = '';
    }
    
    // Сохраняем в данные формы
    const activeForm = formsData.form1.active ? 'form1' : 'form2';
    formsData[activeForm].savedData.quantity = value;
}

// Обновить день даты
function updateDateDay(element) {
    let value = element.textContent.trim();
    const day = parseInt(value);
    if (isNaN(day) || day < 1 || day > 31) {
        const now = new Date();
        value = now.getDate().toString().padStart(2, '0');
    } else {
        value = value.padStart(2, '0');
    }
    element.textContent = value;
    
    // Сохраняем в данные формы
    const activeForm = formsData.form1.active ? 'form1' : 'form2';
    formsData[activeForm].savedData.dateDay = value;
}

// Обновить месяц даты
function updateDateMonth(element) {
    let value = element.textContent.trim();
    const month = parseInt(value);
    if (isNaN(month) || month < 1 || month > 12) {
        const now = new Date();
        value = (now.getMonth() + 1).toString().padStart(2, '0');
    } else {
        value = value.padStart(2, '0');
    }
    element.textContent = value;
    
    // Сохраняем в данные формы
    const activeForm = formsData.form1.active ? 'form1' : 'form2';
    formsData[activeForm].savedData.dateMonth = value;
}

// Обновить год даты
function updateDateYear(element) {
    let value = element.textContent.trim();
    value = value.replace(' г.', '').trim();
    
    const year = parseInt(value);
    const currentYear = new Date().getFullYear();
    
    if (isNaN(year) || year < 2000 || year > 2100) {
        value = currentYear.toString();
    } else {
        value = year.toString();
    }
    
    element.textContent = value + ' г.';
    
    // Сохраняем в данные формы
    const activeForm = formsData.form1.active ? 'form1' : 'form2';
    formsData[activeForm].savedData.dateYear = value;
}

// Остальные функции остаются без изменений (showMenu, createModal, closeModal, 
// showDictionary, getPlaceholderForType, getHintForType, loadDictionaryItems, 
// addDictionaryItem, editDictionaryItem, updateDictionaryItem, deleteDictionaryItem)
// Они используются для работы со справочниками и остаются прежними

// Показать меню справочников
function showMenu(type) {
    console.log('Показываем меню:', type);
    
    closeModal();
    
    let content = '';
    
    if (type === 'main') {
        content = `
            <div class="modal-content" style="
                background: white;
                padding: 20px;
                border-radius: 8px;
                width: 300px;
                box-shadow: 0 10px 30px rgba(0,0,0,0.15);
                border: 1px solid #e0e0e0;
                animation: modalAppear 0.1s ease-out;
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
    }
    
    createModal(content);
    modalHistory.push(type);
    
    setTimeout(() => {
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
                showDictionary(dictType);
            });
        });
        
        document.querySelectorAll('.close-modal-btn').forEach(btn => {
            btn.addEventListener('mouseenter', (e) => {
                e.target.style.background = '#f5f5f5';
            });
            
            btn.addEventListener('mouseleave', (e) => {
                e.target.style.background = e.target.textContent === 'Закрыть' ? '#f8f9fa' : 'none';
            });
            
            btn.addEventListener('click', () => {
                closeModal();
            });
        });
    }, 0);
}

// Создать модальное окно
function createModal(content) {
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
        display: flex;
        justify-content: center;
        align-items: center;
        animation: modalBgAppear 0.1s ease-out;
    `;
    
    modal.innerHTML = content;
    document.body.appendChild(modal);
    
    // Добавляем стили для анимации
    if (!document.querySelector('#modal-animations')) {
        const style = document.createElement('style');
        style.id = 'modal-animations';
        style.textContent = `
            @keyframes modalBgAppear {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            @keyframes modalAppear {
                from { 
                    opacity: 0;
                    transform: translateY(-20px) scale(0.95);
                }
                to { 
                    opacity: 1;
                    transform: translateY(0) scale(1);
                }
            }
            @keyframes modalDisappear {
                from { 
                    opacity: 1;
                    transform: translateY(0) scale(1);
                }
                to { 
                    opacity: 0;
                    transform: translateY(-20px) scale(0.95);
                }
            }
            @keyframes fadeOut {
                from { opacity: 1; }
                to { opacity: 0; }
            }
        `;
        document.head.appendChild(style);
    }
}

// Закрыть модальное окно
function closeModal() {
    const modal = document.querySelector('.modal');
    if (modal) {
        const modalContent = modal.querySelector('.modal-content');
        if (modalContent) {
            modalContent.style.animation = 'modalDisappear 0.2s ease-out forwards';
        }
        modal.style.animation = 'fadeOut 0.2s ease-out forwards';
        setTimeout(() => {
            if (modal.parentNode) {
                modal.parentNode.removeChild(modal);
            }
        }, 200);
    }
    modalHistory = [];
}

// Показать справочник
window.showDictionary = async function(type) {
    console.log('Показываем справочник:', type);
    
    currentDictionary = type;
    
    const dictType = {
        'presenters': 'Предъявители',
        'organizations': 'Организации', 
        'vehicles': 'Транспорт',
        'responsibles': 'Ответственные за ТМЦ'
    };
    
    const content = `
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
            animation: modalAppear 0.1s ease-out;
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
    
    const modal = document.querySelector('.modal');
    if (modal) {
        modal.innerHTML = content;
        
        setTimeout(() => {
            const input = document.getElementById('dict-input');
            const addBtn = document.getElementById('add-dict-item-btn');
            const updateBtn = document.getElementById('update-dict-item-btn');
            
            input.addEventListener('focus', () => {
                input.style.borderColor = '#667eea';
                input.style.boxShadow = '0 0 0 2px rgba(102, 126, 234, 0.1)';
            });
            
            input.addEventListener('blur', () => {
                input.style.borderColor = '#e0e0e0';
                input.style.boxShadow = 'none';
            });
            
            addBtn.addEventListener('mouseenter', () => {
                addBtn.style.background = '#5a6fd8';
                addBtn.style.transform = 'translateY(-1px)';
            });
            
            addBtn.addEventListener('mouseleave', () => {
                addBtn.style.background = '#667eea';
                addBtn.style.transform = 'translateY(0)';
            });
            
            updateBtn.addEventListener('mouseenter', () => {
                updateBtn.style.background = '#3bd46f';
                updateBtn.style.transform = 'translateY(-1px)';
            });
            
            updateBtn.addEventListener('mouseleave', () => {
                updateBtn.style.background = '#43e97b';
                updateBtn.style.transform = 'translateY(0)';
            });
            
            document.getElementById('add-dict-item-btn').addEventListener('click', addDictionaryItem);
            document.getElementById('update-dict-item-btn').addEventListener('click', updateDictionaryItem);
            
            document.querySelector('.back-to-menu-btn').addEventListener('mouseenter', (e) => {
                e.target.style.background = '#f5f5f5';
            });
            
            document.querySelector('.back-to-menu-btn').addEventListener('mouseleave', (e) => {
                e.target.style.background = 'none';
            });
            
            document.querySelector('.back-to-menu-btn').addEventListener('click', () => {
                showMenu('main');
            });
            
            document.getElementById('dict-input').addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    if (editItemId) {
                        updateDictionaryItem();
                    } else {
                        addDictionaryItem();
                    }
                }
            });
        }, 0);
    } else {
        createModal(content);
    }
    
    modalHistory.push(type);
    await loadDictionaryItems(type);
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