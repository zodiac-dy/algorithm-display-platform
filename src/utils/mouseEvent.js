// 导出鼠标悬停处理函数
export const onEnterRowButton = (rowButtonStates, buttonName, rowId) => {
    if (!rowButtonStates || !buttonName || !rowId) {
        console.log('onEnterRowButton, data or param is null, rowButtonStates=%o, buttonName=%s, rowId=%s', rowButtonStates, buttonName, rowId);
        return
    }

    rowButtonStates[rowId] = rowButtonStates[rowId] || {}
    rowButtonStates[rowId][buttonName] = rowButtonStates[rowId][buttonName] = {}
    rowButtonStates[rowId][buttonName].type = 'hover'
    rowButtonStates[rowId][buttonName].typeCN = '悬浮'
    rowButtonStates[rowId][buttonName].color = '#409EFF'
}

// 导出鼠标离开处理函数
export const onLeaveRowButton = (rowButtonStates, buttonName, rowId) => {
    if (!rowButtonStates || !buttonName || !rowId) {
        console.log('onLeaveRowButton, data or param is null, rowButtonStates=%o, buttonName=%s, rowId=%s', rowButtonStates, buttonName, rowId);
        return
    }

    rowButtonStates[rowId] = rowButtonStates[rowId] || {}
    rowButtonStates[rowId][buttonName] = rowButtonStates[rowId][buttonName] = {}
    rowButtonStates[rowId][buttonName].type = 'normal'
    rowButtonStates[rowId][buttonName].typeCN = '正常'
    rowButtonStates[rowId][buttonName].color = 'initial'
}

export const initButtonData = (buttonData, buttonName) => {
    buttonData[buttonName] = buttonData[buttonName] || {};  
    buttonData[buttonName].type = 'normal'
    buttonData[buttonName].typeCN = '正常'
    buttonData[buttonName].color = 'initial'
}

// 导出鼠标悬停处理函数
export const onEnterButton = (buttonData, buttonName) => {
    if (!buttonData || !buttonName ) {
        console.log('onEnterButton, data or param is null, buttonData=%o, buttonName=%s', buttonData, buttonName);
        return
    }
    
    buttonData[buttonName] = buttonData[buttonName] || {};  
    buttonData[buttonName].type = 'hover'
    buttonData[buttonName].typeCN = '悬浮'
    buttonData[buttonName].color = '#409EFF'
}

// 导出鼠标悬停处理函数
export const onLeaveButton = (buttonData, buttonName) => {
    if (!buttonData || !buttonName ) {
        console.log('onLeaveButton, data or param is null, buttonData=%o, buttonName=%s', buttonData, buttonName);
        return
    }
    
    buttonData[buttonName] = buttonData[buttonName] || {};  
    buttonData[buttonName].type = 'normal'
    buttonData[buttonName].typeCN = '正常'
    buttonData[buttonName].color = 'initial'
}

// 导出鼠标点击处理函数
export const onDownButton = (buttonData, buttonName) => {
    if (!buttonData || !buttonName ) {
        console.log('onDownButton, data or param is null, buttonData=%o, buttonName=%s', buttonData, buttonName);
        return
    }
    
    buttonData[buttonName] = buttonData[buttonName] || {};  
    buttonData[buttonName].type = 'click'
    buttonData[buttonName].typeCN = '点击'
    buttonData[buttonName].color = 'initial'
}

// 导出鼠标点击处理函数
export const onUpButton = (buttonData, buttonName) => {
    if (!buttonData || !buttonName ) {
        console.log('onUpButton, data or param is null, buttonData=%o, buttonName=%s', buttonData, buttonName);
        return
    }
    
    buttonData[buttonName] = buttonData[buttonName] || {};  
    buttonData[buttonName].type = 'hover'
    buttonData[buttonName].typeCN = '悬浮'
    buttonData[buttonName].color = 'initial'
}