import {
    settingsForm,
    addContextRuleBtn,
    addMeetingDateCheckbox,
    meetingDateSourceGroup,
    meetingNameTemplatesContainer,
    confirmPromptOnActionCheckbox,
    addMeetingNameTemplateBtn,
    contextRulesContainer,
    promptPreviewContainer,
    promptPreviewContent,
} from '../dom.js';

import { getSettingsFromDOM } from '../utils/helpers.js';

let settings = {};

function addContextRuleRow(pattern = '', prompt = '', isEnabled = true, container, onUpdate) {
    const ruleItem = document.createElement('div');
    ruleItem.className = 'context-rule-item';

    ruleItem.innerHTML = `
        <div class="context-rule-header">
            <label class="context-rule-toggle">
                <input type="checkbox" class="context-rule-enabled" ${isEnabled ? 'checked' : ''}>
                Включено
            </label>
            <input type="text" class="context-rule-pattern input-field" placeholder="Шаблон файла (e.g. *.html)" value="${pattern}">
            <button type="button" class="action-btn remove-rule-btn">&times;</button>
        </div>
        <textarea class="context-rule-prompt" rows="8" placeholder="Добавка к промпту...">${prompt}</textarea>
    `;

    ruleItem.querySelector('.remove-rule-btn').addEventListener('click', () => {
        ruleItem.remove();
        onUpdate();
    });

    ruleItem.querySelector('.context-rule-enabled').addEventListener('change', onUpdate);
    ruleItem.querySelector('.context-rule-pattern').addEventListener('input', onUpdate);
    ruleItem.querySelector('.context-rule-prompt').addEventListener('input', onUpdate);

    container.appendChild(ruleItem);
    return ruleItem;
}

function renderContextFileRules(rules = [], container = document) {
    const isModal = container !== document;
    const localContainer = container.querySelector('.js-context-file-rules-container');
    if (!localContainer) return;
    localContainer.innerHTML = '';

    const onUpdate = isModal
        ? () => container.dispatchEvent(new CustomEvent('modal-content-changed', { bubbles: true }))
        : () => saveSettings(['context_file_rules'], document).then(() => updatePromptPreview());

    if (rules && rules.length > 0) {
        rules.forEach(rule => {
            addContextRuleRow(rule.pattern, rule.prompt, rule.enabled, localContainer, onUpdate);
        });
    } else {
        addContextRuleRow('', '', true, localContainer, onUpdate);
    }
}

async function updatePromptPreview(container = document) {
    const isModal = container !== document;
    const localPromptPreviewContainer = container.querySelector(isModal ? '#modal-preview-col' : '#prompt-preview-container');
    const localPromptPreviewContent = container.querySelector('.js-prompt-preview-content');

    if (!localPromptPreviewContainer || !localPromptPreviewContent) return;

    try {
        const settings = getSettingsFromDOM(container);
        const response = await fetch('/preview_prompt_addition', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        if (data.prompt_text) {
            localPromptPreviewContent.textContent = data.prompt_text;
            localPromptPreviewContainer.style.display = 'block';
        } else {
            localPromptPreviewContainer.style.display = 'none';
        }
    } catch (error) { console.error('Error fetching prompt preview:', error); }
}

function createMeetingNameTemplateRow(template, activeId, isEditable, container = document) {
    const isModal = container !== document;
    const item = document.createElement('div');
    item.className = 'meeting-name-template-item';
    item.dataset.id = template.id;

    const radioId = `template-radio-${template.id}${isModal ? '-modal' : ''}`;
    const radioName = `active_meeting_name_template${isModal ? '_modal' : ''}`;
    const isChecked = template.id === activeId || (activeId === null && template.id === 'null');

    item.innerHTML = `
        <input type="radio" id="${radioId}" name="${radioName}" value="${template.id}" ${isChecked ? 'checked' : ''}>
        <label for="${radioId}" class="meeting-name-template-label"></label>
    `;

    const label = item.querySelector('label');
    if (isEditable) {
        label.innerHTML = `
            <input type="text" class="meeting-name-template-input input-field" value="${template.template}">
            <button type="button" class="action-btn remove-rule-btn">&times;</button>
        `;
        const input = label.querySelector('input');
        const removeBtn = label.querySelector('button');

        if (isModal) {
            // В модалке: input bubbles до modal -> делегированный handler обновит preview;
            // на сервер ничего не отправляем — сохранение только при Confirm.
            removeBtn.addEventListener('click', (e) => {
                e.preventDefault();
                item.remove();
                container.dispatchEvent(new CustomEvent('modal-content-changed', { bubbles: true }));
            });
        } else {
            input.addEventListener('input', () => { saveSettings(['meeting_name_templates'], document).then(() => updatePromptPreview()); });
            removeBtn.addEventListener('click', (e) => {
                e.preventDefault();
                item.remove();
                saveSettings(['meeting_name_templates'], document).then(() => updatePromptPreview());
            });
        }
    } else {
        label.textContent = template.template;
    }

    if (!isModal) {
        item.querySelector('input[type="radio"]').addEventListener('change', () => { saveSettings(['active_meeting_name_template_id'], document).then(() => updatePromptPreview()); });
    }
    // В модалке radio change bubbles до modal — делегированный change handler обновит preview.

    return item;
}

function renderMeetingNameTemplates(templates = [], activeId = null, container = document) {
    const localContainer = container.querySelector('.js-meeting-name-templates-container');
    if (!localContainer) return;
    localContainer.innerHTML = '';

    const noneOption = createMeetingNameTemplateRow({ id: 'null', template: 'Не добавлять' }, activeId, false, container);
    localContainer.appendChild(noneOption);

    templates.forEach(template => {
        const templateRow = createMeetingNameTemplateRow(template, activeId, true, container);
        localContainer.appendChild(templateRow);
    });
}

async function saveSettings(keysToSave = null, container = document) {
    const currentSettings = getSettingsFromDOM(container);

    let settingsToSave = currentSettings;
    if (Array.isArray(keysToSave)) {
        settingsToSave = {};
        for (const key of keysToSave) {
            if (key in currentSettings) {
                settingsToSave[key] = currentSettings[key];
            }
        }
    }

    await fetch('/save_web_settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settingsToSave)
    });
}

export function toggleMeetingDateSourceVisibility(checkbox = addMeetingDateCheckbox, group = meetingDateSourceGroup) { 
    if (group) {
        const isEnabled = checkbox.checked;
        const radios = group.querySelectorAll('input[name="meeting_date_source"]');
        const labels = group.querySelectorAll('label');

        // Убедимся, что у нас есть элементы для работы
        if (!radios.length || !labels.length) return;
        
        radios.forEach(radio => {
            radio.disabled = !isEnabled;
        });

        labels.forEach(label => {
            label.style.color = isEnabled ? '' : '#aaa'; // Делаем текст серым, когда опция отключена
        });
    }
}

export async function loadSettings(settingsObj = null, container = document) {
    if (!settingsObj) {
        const response = await fetch('/get_web_settings');
        settings = await response.json();
    } else {
        settings = settingsObj;
    }
    
    const useCustomPrompt = container.querySelector('input[name="use_custom_prompt"]');
    if(useCustomPrompt) useCustomPrompt.checked = settings.use_custom_prompt;

    const promptAddition = container.querySelector('textarea[name="prompt_addition"]');
    if(promptAddition) promptAddition.value = settings.prompt_addition;

    const localAddMeetingDateCheckbox = container.querySelector('input[name="add_meeting_date"]');
    if(localAddMeetingDateCheckbox) localAddMeetingDateCheckbox.checked = settings.add_meeting_date;

    const dateSourceRadio = container.querySelector(`input[name="meeting_date_source"][value="${settings.meeting_date_source}"]`);
    if (dateSourceRadio) dateSourceRadio.checked = true;

    const localConfirmCheckbox = container.querySelector('input[name="confirm_prompt_on_action"]');
    if(localConfirmCheckbox) localConfirmCheckbox.checked = settings.confirm_prompt_on_action;

    renderMeetingNameTemplates(settings.meeting_name_templates, settings.active_meeting_name_template_id, container);
    toggleMeetingDateSourceVisibility(localAddMeetingDateCheckbox, container.querySelector('.js-meeting-date-source-group'));
    renderContextFileRules(settings.context_file_rules, container);
    updatePromptPreview(container);
}

export function initSettings(container = document, onUpdate = null, initialSettings = null) {
    const isModal = container !== document;
    const form = container.querySelector(isModal ? '#modal-settings-tab' : '#settings-form');
    if (!form) return;

    const updateCallback = onUpdate || (() => saveSettings().then(() => updatePromptPreview()));

    if (!isModal) {
        // Загружаем глобальные настройки для основной страницы
        loadSettings(null, document);

        form.querySelector('#use-custom-prompt')?.addEventListener('change', () => { saveSettings(['use_custom_prompt']).then(() => updatePromptPreview()); });
        form.querySelector('#prompt-addition')?.addEventListener('input', () => { saveSettings(['prompt_addition']).then(() => updatePromptPreview()); });
        form.querySelector('#add-meeting-date')?.addEventListener('change', () => {
            toggleMeetingDateSourceVisibility();
            saveSettings(['add_meeting_date']).then(() => updatePromptPreview());
        });
        form.querySelectorAll('input[name="meeting_date_source"]').forEach(radio => {
            radio.addEventListener('change', () => { saveSettings(['meeting_date_source']).then(() => updatePromptPreview()); });
        });
        form.querySelector('#confirm-prompt-on-action')?.addEventListener('change', () => { saveSettings(['confirm_prompt_on_action']).then(() => updatePromptPreview()); });

        form.addEventListener('submit', (e) => e.preventDefault());
    }
    // Для модалки loadSettings вызывается во внешнем коде (modal.js), не дублируем здесь.

    const localPromptPreviewContainer = container.querySelector(isModal ? '#modal-preview-col' : '#prompt-preview-container');
    if (localPromptPreviewContainer && !isModal) {
        const header = localPromptPreviewContainer.querySelector('h4');
        if (header) {
            header.insertAdjacentHTML('afterbegin', '<span class="expand-icon"></span>');
            localPromptPreviewContainer.classList.add('collapsed');
            header.addEventListener('click', () => {
                localPromptPreviewContainer.classList.toggle('collapsed');
            });
        }
    }

    // Этот обработчик нужен только для основной страницы, а не для модального окна,
    // так как в модальном окне используется делегирование событий.
    if (!isModal) {
        form.querySelectorAll('.settings-group-header').forEach(header => {
            header.addEventListener('click', () => {
                const group = header.closest('.settings-group');
                if (group) group.classList.toggle('collapsed');
            });
        });
    }
    
    const localContextRulesContainer = form.querySelector('.js-context-file-rules-container');
    const addRuleBtn = form.querySelector('.js-add-context-rule-btn');
    const addRuleHandler = () => {
        addContextRuleRow('', '', true, localContextRulesContainer, updateCallback);
    };
    addRuleBtn?.addEventListener('click', addRuleHandler);
    if (addRuleBtn && !isModal) {
        addRuleBtn._handler = addRuleHandler; // Сохраняем ссылку на обработчик для последующего удаления
    }

    const localMeetingNameTemplatesContainer = form.querySelector('.js-meeting-name-templates-container');
    const addTemplateBtn = form.querySelector('.js-add-meeting-name-template-btn');
    const addTemplateHandler = () => {
        const newId = `template-${Date.now()}`;
        const newTemplate = { id: newId, template: '' };
        const newRow = createMeetingNameTemplateRow(newTemplate, null, true, container);
        localMeetingNameTemplatesContainer.appendChild(newRow);
        newRow.querySelector('.meeting-name-template-input').focus();
        if (isModal) {
            updateCallback();
        }
    };
    addTemplateBtn?.addEventListener('click', addTemplateHandler);
    if (addTemplateBtn && !isModal) {
        addTemplateBtn._handler = addTemplateHandler; // Сохраняем ссылку на обработчик
    }
}

export async function getSettings() {
    const response = await fetch('/get_web_settings');
    return await response.json();
}

export { updatePromptPreview, renderMeetingNameTemplates, renderContextFileRules };
