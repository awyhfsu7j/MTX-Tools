/**
 * CSInterface - Adobe Common Extensibility Platform Interface
 * This is a simplified version. For the complete file, download from:
 * https://github.com/Adobe-CEP/CEP-Resources/blob/master/CEP_9.x/CSInterface.js
 */

var CSInterface = (function () {
    'use strict';

    function CSInterface() {}

    // System Path
    CSInterface.prototype.getSystemPath = function(pathType) {
        var path = decodeURI(window.__adobe_cep__.getSystemPath(pathType));
        return path;
    };

    // Evaluate ExtendScript
    CSInterface.prototype.evalScript = function(script, callback) {
        if (callback === null || callback === undefined) {
            callback = function(result) {};
        }
        window.__adobe_cep__.evalScript(script, callback);
    };

    // Get Extension ID
    CSInterface.prototype.getExtensionID = function() {
        return window.__adobe_cep__.getExtensionId();
    };

    // Open URL in default browser
    CSInterface.prototype.openURLInDefaultBrowser = function(url) {
        window.cep.util.openURLInDefaultBrowser(url);
    };

    // Get OS Information
    CSInterface.prototype.getOSInformation = function() {
        var OSVersion = window.__adobe_cep__.getOSInformation();
        return OSVersion;
    };

    // Get Application ID
    CSInterface.prototype.getApplicationID = function() {
        var AppID = this.hostEnvironment.appId;
        return AppID;
    };

    // Host Environment
    CSInterface.prototype.hostEnvironment = JSON.parse(window.__adobe_cep__.getHostEnvironment());

    // Dispatch Event
    CSInterface.prototype.dispatchEvent = function(event) {
        if (typeof event.data == "object") {
            event.data = JSON.stringify(event.data);
        }
        window.__adobe_cep__.dispatchEvent(event);
    };

    // Add Event Listener
    CSInterface.prototype.addEventListener = function(type, listener, obj) {
        window.__adobe_cep__.addEventListener(type, listener, obj);
    };

    // Remove Event Listener
    CSInterface.prototype.removeEventListener = function(type, listener, obj) {
        window.__adobe_cep__.removeEventListener(type, listener, obj);
    };

    // Request Open Extension
    CSInterface.prototype.requestOpenExtension = function(extensionId, params) {
        window.__adobe_cep__.requestOpenExtension(extensionId, params);
    };

    // Get Extensions
    CSInterface.prototype.getExtensions = function(extensionIds) {
        var extensionIdsStr = JSON.stringify(extensionIds);
        var extensionsStr = window.__adobe_cep__.getExtensions(extensionIdsStr);
        var extensions = JSON.parse(extensionsStr);
        return extensions;
    };

    // Get Network Preferences
    CSInterface.prototype.getNetworkPreferences = function() {
        var result = window.__adobe_cep__.getNetworkPreferences();
        var networkPre = JSON.parse(result);
        return networkPre;
    };

    // Initialize Resource Bundle
    CSInterface.prototype.initResourceBundle = function() {
        var resourceBundle = JSON.parse(window.__adobe_cep__.initResourceBundle());
        var resElms = document.querySelectorAll('[data-locale]');
        for (var n = 0; n < resElms.length; n++) {
            var resEl = resElms[n];
            var key = resEl.getAttribute('data-locale');
            if (key && resourceBundle[key]) {
                var text = resourceBundle[key];
                resEl.innerHTML = text;
            }
        }
    };

    // Set Scale Factor Name
    CSInterface.prototype.setScaleFactorChangedHandler = function(handler) {
        window.__adobe_cep__.setScaleFactorChangedHandler(handler);
    };

    // Current API Version
    CSInterface.prototype.getCurrentApiVersion = function() {
        var apiVersion = JSON.parse(window.__adobe_cep__.getCurrentApiVersion());
        return apiVersion;
    };

    // Set Context Menu
    CSInterface.prototype.setContextMenu = function(menu, callback) {
        window.__adobe_cep__.invokeAsync("setContextMenu", menu, callback);
    };

    // Set Context Menu by JSON
    CSInterface.prototype.setContextMenuByJSON = function(menu, callback) {
        window.__adobe_cep__.invokeAsync("setContextMenuByJSON", menu, callback);
    };

    // Update Context Menu by JSON
    CSInterface.prototype.updateContextMenuByJSON = function(menu, callback) {
        window.__adobe_cep__.invokeAsync("updateContextMenuByJSON", menu, callback);
    };

    // Is Window Visible
    CSInterface.prototype.isWindowVisible = function() {
        return window.__adobe_cep__.isWindowVisible();
    };

    // Resize Window
    CSInterface.prototype.resizeContent = function(width, height) {
        window.__adobe_cep__.resizeContent(width, height);
    };

    // Register Invalid Certificate Callback
    CSInterface.prototype.registerInvalidCertificateCallback = function(callback) {
        return window.__adobe_cep__.registerInvalidCertificateCallback(callback);
    };

    // Register Keyboard Events
    CSInterface.prototype.registerKeyEventsInterest = function(keyEventsInterest) {
        return window.__adobe_cep__.registerKeyEventsInterest(keyEventsInterest);
    };

    // Set Window Title
    CSInterface.prototype.setWindowTitle = function(title) {
        window.__adobe_cep__.invokeSync("setWindowTitle", title);
    };

    // Get Window Title
    CSInterface.prototype.getWindowTitle = function() {
        return window.__adobe_cep__.invokeSync("getWindowTitle", "");
    };

    // CSInterface constants
    CSInterface.THEME_COLOR_CHANGED_EVENT = "com.adobe.csxs.events.ThemeColorChanged";
    
    // System paths
    CSInterface.SystemPath = {
        USER_DATA: "userData",
        COMMON_FILES: "commonFiles",
        MY_DOCUMENTS: "myDocuments",
        APPLICATION: "application",
        EXTENSION: "extension",
        HOST_APPLICATION: "hostApplication"
    };

    // Color types
    CSInterface.ColorType = {
        RGB: "rgb",
        GRADIENT: "gradient",
        NONE: "none"
    };

    return CSInterface;
}());