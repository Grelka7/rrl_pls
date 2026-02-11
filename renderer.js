// Добавить глобальные стили для модальных окон
const style = document.createElement('style');
style.textContent = `
 
    .modal-content {
        max-width: calc(100% - 5px) !important;
        max-height: calc(100vh - 60px) !important;
        margin: auto !important;
        box-sizing: border-box !important;
    }

`;
document.head.appendChild(style);

const { ipcRenderer } = require('electron');
let currentDictionary = '';
let editItemId = null;
let currentPassNumber = 1;
let modalHistory = [];

// Инициализация при загрузке
document.addEventListener('DOMContentLoaded', async () => {
    console.log('DOM загружен, инициализируем...'); 
    
    // Логируем текущие данные в localStorage для отладки
    console.log('Текущие данные в localStorage:');
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key.startsWith('form_') || key.includes('permission') || key.includes('pass')) {
            console.log(`${key}: ${localStorage.getItem(key)}`);
        }
    }
    
    try {
        // Ждем инициализации базы данных
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Загружаем следующий номер пропуска из базы данных
        await loadNextPassNumber();
        
        // Устанавливаем текущую дату (но сначала загружаем сохраненные значения)
        setCurrentDate();
        
        // Загружаем данные из базы
        await loadDataFromDatabase();
        
        // Загружаем сохраненные значения формы из localStorage
        loadFormData();
        
        // Инициализируем поле разрешения (ВАЖНО!)
        initPermissionField();
        
        // Инициализируем обработчики событий
        initEventHandlers();
        
        console.log('Инициализация завершена успешно');
    } catch (error) {
        console.error('Ошибка инициализации:', error);
        alert('Ошибка инициализации базы данных. Пожалуйста, перезагрузите приложение.');
    }
});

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
        
        // Обновляем номер на экране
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
        // Предъявитель
        const savedPresenter = localStorage.getItem('form_presenter');
        if (savedPresenter && savedPresenter.trim() !== '') {
            const presenterField = document.querySelector('.presenter-field .field-value');
            if (presenterField) presenterField.textContent = savedPresenter;
        }
        
        // Организация
        const savedOrganization = localStorage.getItem('form_organization');
        if (savedOrganization && savedOrganization.trim() !== '') {
            const organizationField = document.querySelector('.organization-field .field-value');
            if (organizationField) organizationField.textContent = savedOrganization;
        }
        
        // Место доставки
        const savedDestination = localStorage.getItem('form_destination');
        if (savedDestination && savedDestination.trim() !== '') {
            const destinationField = document.querySelector('.destination-field .field-value');
            if (destinationField) destinationField.textContent = savedDestination;
        }
        
        // Транспорт (марка, гос.номер ТС)
        const savedVehicle = localStorage.getItem('form_vehicle');
        if (savedVehicle && savedVehicle.trim() !== '') {
            const vehicleField = document.querySelector('.pass-top .pass-field:nth-child(5) .field-value');
            if (vehicleField) vehicleField.textContent = savedVehicle;
        }
        
        // Ответственный за ТМЦ
        const savedResponsible = localStorage.getItem('form_responsible');
        if (savedResponsible && savedResponsible.trim() !== '') {
            const responsibleField = document.querySelector('.pass-bottom .pass-field:nth-child(2) .field-value');
            if (responsibleField) responsibleField.textContent = savedResponsible;
        }
        
        // Количество мест
        const savedQuantity = localStorage.getItem('form_quantity');
        if (savedQuantity && savedQuantity.trim() !== '') {
            const quantityField = document.querySelector('.pass-bottom .pass-field:first-child .field-value');
            if (quantityField) quantityField.textContent = savedQuantity;
        } else if (quantityField) {
            // Устанавливаем значение по умолчанию только если нет сохраненного
            quantityField.textContent = '';
        }
        
        // ТМЦ
        const savedTmc = localStorage.getItem('tmc_content');
        if (savedTmc && savedTmc.trim() !== '') {
            const tmcTextarea = document.querySelector('.tmc-textarea');
            if (tmcTextarea) {
                tmcTextarea.value = savedTmc;
            } else {
                // Если текстовое поле еще не создано, сохраняем значение для последующей установки
                setTimeout(() => {
                    const delayedTmcTextarea = document.querySelector('.tmc-textarea');
                    if (delayedTmcTextarea) {
                        delayedTmcTextarea.value = savedTmc;
                    }
                }, 100);
            }
        }
        
        console.log('Данные формы загружены из localStorage');
    } catch (error) {
        console.error('Ошибка загрузки данных формы:', error);
    }
}

// Инициализация поля разрешения (ОСНОВНОЕ ИСПРАВЛЕНИЕ)
function initPermissionField() {
    console.log('Инициализация поля разрешения...');
    
    // Находим поле разрешения
    const permissionField = document.querySelector('.pass-bottom .pass-field:nth-child(3) .pass-field-content');
    if (!permissionField) {
        console.error('Поле разрешения не найдено!');
        return;
    }
    
    // Получаем сохраненное значение или используем значение по умолчанию
    const savedPermission = localStorage.getItem('form_permission');
    console.log('Сохраненное разрешение из localStorage:', savedPermission);
    
    const permissionValue = savedPermission && savedPermission.trim() !== '' ? savedPermission.trim() : 'вывоз';
    console.log('Устанавливаем разрешение:', permissionValue);
    
    // Обновляем HTML поля разрешения
    permissionField.innerHTML = `Разрешён <span style="margin: 0 10mm; cursor: pointer;" title="Нажмите для выбора разрешения">${permissionValue}</span>`;
    
    // Добавляем обработчик клика на спан
    const permissionSpan = permissionField.querySelector('span');
    if (permissionSpan) {
        // Удаляем старые обработчики и создаем новый элемент
        const newSpan = permissionSpan.cloneNode(true);
        permissionSpan.parentNode.replaceChild(newSpan, permissionSpan);
        
        newSpan.addEventListener('click', function(e) {
            console.log('Клик по полю разрешения');
            e.stopPropagation();
            showPermissionDropdown(this);
        });
    }
    
    console.log('Поле разрешения инициализировано с значением:', permissionValue);
}

// Сохранить значения формы в localStorage
function saveFormData() {
    console.log('Сохранение данных формы...');
    
    try {
        // Предъявитель
        const presenterField = document.querySelector('.presenter-field .field-value');
        if (presenterField && presenterField.textContent.trim() !== '') {
            localStorage.setItem('form_presenter', presenterField.textContent.trim());
        }
        
        // Организация
        const organizationField = document.querySelector('.organization-field .field-value');
        if (organizationField && organizationField.textContent.trim() !== '') {
            localStorage.setItem('form_organization', organizationField.textContent.trim());
        }
        
        // Место доставки
        const destinationField = document.querySelector('.destination-field .field-value');
        if (destinationField && destinationField.textContent.trim() !== '') {
            localStorage.setItem('form_destination', destinationField.textContent.trim());
        }
        
        // Транспорт (марка, гос.номер ТС)
        const vehicleField = document.querySelector('.pass-top .pass-field:nth-child(5) .field-value');
        if (vehicleField && vehicleField.textContent.trim() !== '') {
            localStorage.setItem('form_vehicle', vehicleField.textContent.trim());
        }
        
        // Ответственный за ТМЦ
        const responsibleField = document.querySelector('.pass-bottom .pass-field:nth-child(2) .field-value');
        if (responsibleField && responsibleField.textContent.trim() !== '') {
            localStorage.setItem('form_responsible', responsibleField.textContent.trim());
        }
        
        // Количество мест
        const quantityField = document.querySelector('.pass-bottom .pass-field:first-child .field-value');
        if (quantityField && quantityField.textContent.trim() !== '') {
            localStorage.setItem('form_quantity', quantityField.textContent.trim());
        }
        
        // Разрешение - ВАЖНО: сохраняем сразу в двух местах
        const permissionSpan = document.querySelector('.pass-bottom .pass-field:nth-child(3) .pass-field-content span');
        if (permissionSpan && permissionSpan.textContent.trim() !== '') {
            const permissionValue = permissionSpan.textContent.trim();
            localStorage.setItem('form_permission', permissionValue);
            console.log('РАЗРЕШЕНИЕ сохранено в localStorage:', permissionValue);
        }
        
        // ТМЦ
        const tmcTextarea = document.querySelector('.tmc-textarea');
        if (tmcTextarea) {
            localStorage.setItem('tmc_content', tmcTextarea.value.trim());
        }
        
        // Сохраняем дату, месяц и год
        const dateValue = document.querySelector('.date-value');
        if (dateValue) {
            localStorage.setItem('form_date', dateValue.textContent.trim());
        }
        
        const monthValue = document.querySelector('.month-value');
        if (monthValue) {
            localStorage.setItem('form_month', monthValue.textContent.trim());
        }
        
        const dateParts = document.querySelectorAll('.date-part');
        if (dateParts.length >= 3) {
            const yearText = dateParts[2].textContent.replace(' г.', '').trim();
            if (yearText) {
                localStorage.setItem('form_year', yearText);
            }
        }
        
        console.log('Все данные формы сохранены в localStorage');
        
        // Для отладки: показываем что сохранилось
        console.log('Текущее разрешение в localStorage после сохранения:', localStorage.getItem('form_permission'));
        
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
    
    // Обработчик для печати
    const printBtn = document.querySelector('.print-header-btn');
    if (printBtn) {
        printBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            console.log('Начало процесса печати...');
            
            try {
                // 1. Сохраняем текущий пропуск с текущим номером
                console.log('Сохранение пропуска №', currentPassNumber, '...');
                await saveCurrentPass();
                
                // 2. Обновляем номер пропуска в базе данных для следующего использования
                console.log('Обновление номера пропуска в базе на:', currentPassNumber);
                await ipcRenderer.invoke('database:updatePassNumber', currentPassNumber);
                
                // 3. Увеличиваем номер пропуска для следующего использования
                const nextNumber = currentPassNumber + 1;
                console.log('Следующий номер пропуска будет:', nextNumber);
                
                // 4. Обновляем номер на экране
                document.querySelector('.pass-number').textContent = nextNumber;
                
                // 5. Сохраняем новый номер в переменную
                currentPassNumber = nextNumber;
                
                // 6. Сохраняем номер пропуска в localStorage для восстановления при перезагрузке
                localStorage.setItem('lastPassNumber', currentPassNumber);
                
                // 7. Выполняем печать
                console.log('Запуск печати...');
                window.print();
                
                console.log('Процесс печати завершен успешно. Номер пропуска обновлен.');
                
            } catch (error) {
                console.error('Ошибка при печати:', error);
                alert('Ошибка при сохранении пропуска: ' + error.message);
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
        
        // Загружаем сохраненное значение из localStorage (уже должно быть загружено в loadFormData)
        const savedTmc = localStorage.getItem('tmc_content');
        if (savedTmc && savedTmc.trim() !== '') {
            textarea.value = savedTmc;
        } else {
            textarea.value = '';
        }
        
        textarea.addEventListener('input', (e) => {
            // Сохраняем в localStorage при каждом вводе
            localStorage.setItem('tmc_content', e.target.value);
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
    
    // Также сохраняем при изменении через выпадающие списки
    document.addEventListener('DOMSubtreeModified', (e) => {
        // Проверяем, изменились ли поля со значениями
        const fieldValues = document.querySelectorAll('.field-value');
        fieldValues.forEach(field => {
            if (field.textContent && field.textContent.trim() !== '') {
                // Проверяем, есть ли этот элемент в localStorage
                const fieldId = getFieldId(field);
                if (fieldId) {
                    const currentValue = field.textContent.trim();
                    const savedValue = localStorage.getItem(fieldId);
                    if (currentValue !== savedValue) {
                        saveFormData();
                    }
                }
            }
        });
    });
    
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

// Функция для получения ID поля
function getFieldId(field) {
    const parent = field.closest('.pass-field');
    if (parent.classList.contains('presenter-field')) return 'form_presenter';
    if (parent.classList.contains('organization-field')) return 'form_organization';
    if (parent.classList.contains('destination-field')) return 'form_destination';
    
    const label = parent.querySelector('.field-label');
    if (label) {
        if (label.textContent.includes('Марка, гос. номер ТС')) return 'form_vehicle';
        if (label.textContent.includes('Подпись ответственного')) return 'form_responsible';
        if (label.textContent.includes('Количество мест')) return 'form_quantity';
    }
    
    return null;
}

// Показать выпадающий список для разрешений (ИСПРАВЛЕННАЯ ВЕРСИЯ)
function showPermissionDropdown(element) {
    console.log('Показываем dropdown для разрешений, элемент:', element);
    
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
            
            // Обновляем текст в элементе
            element.textContent = permission;
            
            // Сразу сохраняем в localStorage
            localStorage.setItem('form_permission', permission);
            console.log('Разрешение сохранено в localStorage:', permission);
            
            // Обновляем структуру поля разрешения
            const permissionField = document.querySelector('.pass-bottom .pass-field:nth-child(3) .pass-field-content');
            if (permissionField) {
                permissionField.innerHTML = `Разрешён <span style="margin: 0 10mm; cursor: pointer;" title="Нажмите для выбора разрешения">${permission}</span>`;
                
                const span = permissionField.querySelector('span');
                if (span) {
                    const newSpan = span.cloneNode(true);
                    span.parentNode.replaceChild(newSpan, span);
                    
                    newSpan.addEventListener('click', function(e) {
                        console.log('Клик по обновленному полю разрешения');
                        e.stopPropagation();
                        showPermissionDropdown(this);
                    });
                }
            }
            
            dropdown.remove();
            
            // Вызываем общее сохранение формы
            saveFormData();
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
    const itemHeight = 45; // примерная высота одного элемента
    const maxDropdownHeight = 300;
    const dropdownHeight = Math.min(items.length * itemHeight, maxDropdownHeight);
    
    // Определяем позицию сверху
    let topPosition;
    const windowHeight = window.innerHeight;
    
    if (type === 'responsible') {
        // Для ответственных открываем по центру элемента
        const desiredTop = rect.top + rect.height/2 - dropdownHeight/2;
        
        // Проверяем границы окна
        if (desiredTop < 0) {
            // Если не помещается сверху, прижимаем к верху
            topPosition = '0px';
        } else if (desiredTop + dropdownHeight > windowHeight) {
            // Если не помещается снизу, прижимаем к низу
            topPosition = `${windowHeight - dropdownHeight}px`;
        } else {
            // Иначе открываем по центру
            topPosition = `${desiredTop}px`;
        }
    } else {
        // Для остальных типов открываем снизу
        if (rect.bottom + dropdownHeight > windowHeight) {
            // Если не помещается снизу, открываем сверху
            topPosition = `${rect.top - dropdownHeight}px`;
        } else {
            // Открываем под элементом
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
                saveFormData(); // Сохраняем выбор
            } else {
                console.error('Не удалось найти элемент с селектором:', selector);
                element.textContent = displayText;
                saveFormData(); // Сохраняем выбор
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

// Обновить количество
function updateQuantity(element) {
    const value = element.textContent.trim();
    if (!value) {
        element.textContent = '';
    }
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
}

// Показать меню справочников
// Показать меню справочников - ИСПРАВЛЕННАЯ ВЕРСИЯ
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
                if (dictType) {
                    showDictionary(dictType);
                }
            });
        });
        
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
    }, 0);
}
// Создать модальное окно
// Создать модальное окно - ИСПРАВЛЕННАЯ ВЕРСИЯ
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
        animation: modalBgAppear 0.1s ease-out;
    `;
    
    modal.innerHTML = content;
    document.body.appendChild(modal);
    
    // Добавляем стили для анимации если их нет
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
    
    // Добавляем обработчик для закрытия при клике на фон
    setTimeout(() => {
        modal.addEventListener('click', function(e) {
            if (e.target === modal) {
                closeModal();
            }
        });
    }, 0);
    
    return modal;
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
    } 
    
    
    
    else {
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
                align-items: flex-start; /* Изменили на flex-start для многострочного текста */
                transition: all 0.2s ease;
                background: ${index % 2 === 0 ? '#fafafa' : 'white'};
                min-height: 32px; /* Увеличили минимальную высоту для переноса */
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
                    padding: 2px 5px 2px 0; /* Убрали правый padding, добавили вертикальный */
                    text-align: left;
                    word-wrap: break-word;
                    word-break: break-word;
                    overflow-wrap: break-word;
                    white-space: normal;
                    min-height: 24px;
                    max-width: calc(100% - 60px); /* Ограничиваем ширину текста */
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
                    margin-left: auto; /* Сдвигаем кнопки вправо */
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

// Сохранить текущий пропуск
async function saveCurrentPass() {
    console.log('Сохранение текущего пропуска №', currentPassNumber, '...');
    
    try {
        // Получаем все данные с формы
        const presenter = document.querySelector('.presenter-field .field-value')?.textContent || '';
        const organization = document.querySelector('.organization-field .field-value')?.textContent || '';
        const destination = document.querySelector('.destination-field .field-value')?.textContent || '';
        const vehicleField = document.querySelector('.pass-top .pass-field:nth-child(5) .field-value') || 
                           document.querySelector('[data-field-id="vehicle-field"]');
        const vehicle = vehicleField ? vehicleField.textContent : '';
        const responsible = document.querySelector('.pass-bottom .pass-field:nth-child(2) .field-value')?.textContent || '';
        const tmcTextarea = document.querySelector('.tmc-textarea');
        const tmcName = tmcTextarea ? tmcTextarea.value : '';
        const quantity = document.querySelector('.pass-bottom .pass-field:first-child .field-value')?.textContent || '';
        
        // Получаем разрешение (внос/вынос/ввоз/вывоз)
        const permissionField = document.querySelector('.pass-bottom .pass-field:nth-child(3) .pass-field-content span');
        const permission = permissionField ? permissionField.textContent.trim() : 'вывоз';
        
        // Получаем дату
        const dateDay = document.querySelector('.date-value')?.textContent || '';
        const dateMonth = document.querySelector('.month-value')?.textContent || '';
        
        // Получаем год (последняя часть даты)
        let dateYear = new Date().getFullYear().toString();
        const dateParts = document.querySelectorAll('.date-part');
        if (dateParts.length >= 3) {
            const yearText = dateParts[2].textContent.replace(' г.', '').trim();
            if (yearText) {
                dateYear = yearText;
            }
        }
        
        const passData = {
            pass_number: currentPassNumber,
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
        
        console.log('Данные для сохранения пропуска №', currentPassNumber, ':', passData);
        
        // Сохраняем пропуск в базу данных
        const result = await ipcRenderer.invoke('database:savePass', passData);
        console.log('Пропуск сохранен в базу данных с ID:', result?.id);
        
        return true;
        
    } catch (error) {
        console.error('Ошибка сохранения пропуска:', error);
        throw error;
    }
}