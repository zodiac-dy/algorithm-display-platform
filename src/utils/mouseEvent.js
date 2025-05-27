// 导出鼠标悬停处理函数
export const onEnterRowButton = (rowButtonStates, buttonName, rowId) => {
    if (!rowButtonStates || !buttonName || !rowId) {
        console.log('onRowButtonMouseEnter, data or param is null, rowButtonStates=%o, buttonName=%s, rowId=%s',
                        rowButtonStates, buttonName, rowId);
        return
    }

    rowButtonStates[rowId] = rowButtonStates[rowId] || {}
    rowButtonStates[rowId][buttonName] = rowButtonStates[rowId][buttonName] = {}
    rowButtonStates[rowId][buttonName].type = '悬浮'
    rowButtonStates[rowId][buttonName].color = '#409EFF'
}

// 导出鼠标离开处理函数
export const onLeaveRowButton = (rowButtonStates, buttonName, rowId) => {
    if (!rowButtonStates || !buttonName || !rowId) {
        console.log('onRowButtonMouseEnter, data or param is null, rowButtonStates=%o, buttonName=%s, rowId=%s',
                        rowButtonStates, buttonName, rowId);
        return
    }

    rowButtonStates[rowId] = rowButtonStates[rowId] || {}
    rowButtonStates[rowId][buttonName] = rowButtonStates[rowId][buttonName] = {}
    rowButtonStates[rowId][buttonName].type = '正常'
    rowButtonStates[rowId][buttonName].color = 'initial'
}

// 导出鼠标悬停处理函数
export const onEnterButton = (buttonData, buttonName) => {
    if (!buttonData || !buttonName ) {
        console.log('onButtonMouseEnter, data or param is null, buttonData=%o, buttonName=%s', 
                        buttonData, buttonName); // 修正原日志中的错误变量名
        return
    }
    if (!buttonData) {
        console.log("handleButtonMouseEnter, data or param is null") 
        return
    } 
    
    buttonData[buttonName] = buttonData[buttonName] || {};  
    buttonData[buttonName].type = '悬浮'
    buttonData[buttonName].color = '#409EFF'
}

// 导出鼠标悬停处理函数
export const onLeaveButton = (buttonData, buttonName) => {
    if (!buttonData || !buttonName ) {
        console.log('onButtonMouseEnter, data or param is null, buttonData=%o, buttonName=%s', 
                        buttonData, buttonName); // 修正原日志中的错误变量名
        return
    }
    if (!buttonData) {
        console.log("handleButtonMouseEnter, data or param is null") 
        return
    } 
    
    buttonData[buttonName] = buttonData[buttonName] || {};  
    buttonData[buttonName].type = '正常'
    buttonData[buttonName].color = 'initial'
}
