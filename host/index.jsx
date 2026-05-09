function getActiveComp() {
    var comp = app.project.activeItem;
    if (!comp || !(comp instanceof CompItem)) return null;
    return comp;
}

function getSelectedLayers() {
    var comp = getActiveComp();
    if (!comp) return [];
    return comp.selectedLayers;
}

function setAnchorPoint(position) {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });

    app.beginUndoGroup("Set Anchor");
    try {
        for (var i = 0; i < layers.length; i++) {
            var L = layers[i];
            var w, h, ox, oy;
            if (L instanceof TextLayer) {
                var rect = L.sourceRectAtTime(comp.time, false);
                w = rect.width; h = rect.height;
                ox = rect.left; oy = rect.top;
            } else {
                w = L.width; h = L.height;
                ox = 0; oy = 0;
            }
            var ax, ay;

            if (position == "TL") { ax = ox; ay = oy; }
            else if (position == "TC") { ax = ox+w/2; ay = oy; }
            else if (position == "TR") { ax = ox+w; ay = oy; }
            else if (position == "ML") { ax = ox; ay = oy+h/2; }
            else if (position == "MC") { ax = ox+w/2; ay = oy+h/2; }
            else if (position == "MR") { ax = ox+w; ay = oy+h/2; }
            else if (position == "BL") { ax = ox; ay = oy+h; }
            else if (position == "BC") { ax = ox+w/2; ay = oy+h; }
            else if (position == "BR") { ax = ox+w; ay = oy+h; }

            var oldA = L.transform.anchorPoint.value;
            var pos = L.transform.position.value;
            var sc = L.transform.scale.value;

            var dx = (ax - oldA[0]) * sc[0] / 100;
            var dy = (ay - oldA[1]) * sc[1] / 100;

            L.transform.anchorPoint.setValue([ax, ay]);
            if (L.threeDLayer) L.transform.position.setValue([pos[0]+dx, pos[1]+dy, pos[2]]);
            else L.transform.position.setValue([pos[0]+dx, pos[1]+dy]);
        }
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Anchor set" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function preCompSeparate() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });

    app.beginUndoGroup("PreComp Separate");
    try {
        var layerData = [];
        for (var i = 0; i < layers.length; i++) {
            layerData.push({ index: layers[i].index, layer: layers[i] });
        }
        layerData.sort(function(a, b) { return b.index - a.index; });

        var count = 0;
        for (var j = 0; j < layerData.length; j++) {
            try {
                var data = layerData[j];
                var layer = data.layer;
                var layerIndex = data.index;
                var originalName = layer.name;

                var originalInPoint = layer.inPoint;
                var originalOutPoint = layer.outPoint;
                var originalStartTime = layer.startTime;
                var newDuration = originalOutPoint - originalInPoint;
                var isAdjOrSolid = (layer.source && layer.source.mainSource && layer.source.mainSource instanceof SolidSource);
                var sourceIn = isAdjOrSolid ? 0 : (originalInPoint - originalStartTime);

                var newComp = comp.layers.precompose([layerIndex], originalName, true);

                if (newComp) {
                    newComp.frameRate = comp.frameRate;
                    var newLayer = null;
                    for (var k = 1; k <= comp.numLayers; k++) {
                        if (comp.layer(k).source === newComp) {
                            newLayer = comp.layer(k);
                            break;
                        }
                    }
                    if (newLayer) {
                        newLayer.startTime = originalInPoint;
                        newLayer.inPoint = originalInPoint;
                        newLayer.outPoint = originalOutPoint;
                    }
                    var preCompLayer = newComp.layer(1);
                    if (preCompLayer) {
                        preCompLayer.startTime = -sourceIn;
                        preCompLayer.inPoint = 0;
                        preCompLayer.outPoint = newDuration;
                    }
                    newComp.duration = newDuration;
                }
                count++;
            } catch (e) {}
        }

        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "PreComped " + count + " separately" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function preCompTogether() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });

    app.beginUndoGroup("PreComp Together");
    try {
        var indices = [];
        var minIn = null;
        var maxOut = null;
        var topLayer = layers[0];

        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            var isAdjOrSolid = (layer.adjustmentLayer || (layer.source && layer.source.mainSource && layer.source.mainSource instanceof SolidSource));
            if (!isAdjOrSolid) {
                if (minIn === null || layer.inPoint < minIn) minIn = layer.inPoint;
                if (maxOut === null || layer.outPoint > maxOut) maxOut = layer.outPoint;
            }
            if (layer.index < topLayer.index) topLayer = layer;
            indices.push(layer.index);
        }

        if (minIn === null) minIn = layers[0].inPoint;
        if (maxOut === null) maxOut = layers[0].outPoint;

        var precompName = topLayer.name;

        comp.layers.precompose(indices, precompName, true);
        var newLayer = comp.layer(precompName);
        var newComp = newLayer.source;

        if (newComp) {
            newComp.frameRate = comp.frameRate;
            var duration = maxOut - minIn;
            newLayer.startTime = minIn;
            newLayer.inPoint = minIn;
            newLayer.outPoint = maxOut;

            for (var j = 1; j <= newComp.numLayers; j++) {
                var innerLayer = newComp.layer(j);
                innerLayer.inPoint -= minIn;
                innerLayer.outPoint -= minIn;
                innerLayer.startTime -= minIn;
            }
            newComp.duration = duration;
            newComp.workAreaStart = 0;
            newComp.workAreaDuration = duration;
        }

        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "PreComped together" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function fitToComp() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });

    app.beginUndoGroup("Fit to Comp");
    try {
        for (var i = 0; i < layers.length; i++) {
            var L = layers[i];
            var scaleW = (comp.width / L.width) * 100;
            var scaleH = (comp.height / L.height) * 100;
            var scale = Math.min(scaleW, scaleH);
            L.transform.scale.setValue([scale, scale]);
            if (L.threeDLayer) L.transform.position.setValue([comp.width/2, comp.height/2, L.transform.position.value[2]]);
            else L.transform.position.setValue([comp.width/2, comp.height/2]);
        }
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Fit " + layers.length + " layer(s)" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function createNull() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    app.beginUndoGroup("Null");
    var layers = getSelectedLayers();
    var n = comp.layers.addNull();
    n.name = "Null";
    if (layers.length > 0) {
        var topLayer = layers[0];
        for (var i = 1; i < layers.length; i++) {
            if (layers[i].index < topLayer.index) topLayer = layers[i];
        }
        n.startTime = topLayer.inPoint;
        n.inPoint = topLayer.inPoint;
        n.outPoint = topLayer.outPoint;
        n.moveBefore(topLayer);
    }
    app.endUndoGroup();
    return JSON.stringify({ success: true, message: "Null created" });
}

function createSolid() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    app.beginUndoGroup("Solid");
    var layers = getSelectedLayers();
    var randomColor = [Math.random(), Math.random(), Math.random()];
    var s = comp.layers.addSolid(randomColor, "Solid", comp.width, comp.height, 1);
    if (layers.length > 0) {
        var topLayer = layers[0];
        for (var i = 1; i < layers.length; i++) {
            if (layers[i].index < topLayer.index) topLayer = layers[i];
        }
        s.startTime = topLayer.inPoint;
        s.inPoint = topLayer.inPoint;
        s.outPoint = topLayer.outPoint;
        s.moveBefore(topLayer);
    }
    app.endUndoGroup();
    return JSON.stringify({ success: true, message: "Solid created" });
}

function createAdjustment() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    app.beginUndoGroup("Adj");
    var layers = getSelectedLayers();
    var a = comp.layers.addSolid([0.8,0.6,1], "Adjustment", comp.width, comp.height, 1);
    a.adjustmentLayer = true;
    a.label = 5;
    if (layers.length > 0) {
        var topLayer = layers[0];
        for (var i = 1; i < layers.length; i++) {
            if (layers[i].index < topLayer.index) topLayer = layers[i];
        }
        a.startTime = topLayer.inPoint;
        a.inPoint = topLayer.inPoint;
        a.outPoint = topLayer.outPoint;
        a.moveBefore(topLayer);
    }
    app.endUndoGroup();
    return JSON.stringify({ success: true, message: "Adjustment created" });
}

function createCamera() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    app.beginUndoGroup("Cam");
    var layers = getSelectedLayers();
    var cam = comp.layers.addCamera("Camera", [comp.width/2, comp.height/2]);
    cam.transform.position.setValue([comp.width/2, comp.height/2, -1500]);
    cam.transform.pointOfInterest.setValue([comp.width/2, comp.height/2, 0]);
    if (layers.length > 0) {
        var topLayer = layers[0];
        for (var i = 1; i < layers.length; i++) {
            if (layers[i].index < topLayer.index) topLayer = layers[i];
        }
        cam.startTime = topLayer.inPoint;
        cam.inPoint = topLayer.inPoint;
        cam.outPoint = topLayer.outPoint;
        cam.moveBefore(topLayer);
    }
    app.endUndoGroup();
    return JSON.stringify({ success: true, message: "Camera created" });
}

function createShape() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    app.beginUndoGroup("Shape");
    var layers = getSelectedLayers();
    var sh = comp.layers.addShape();
    sh.name = "Shape";
    var c = sh.property("Contents");
    c.addProperty("ADBE Vector Shape - Rect").property("Size").setValue([200,200]);
    c.addProperty("ADBE Vector Graphic - Fill").property("Color").setValue([1,1,1]);
    sh.transform.position.setValue([comp.width/2, comp.height/2]);
    if (layers.length > 0) {
        var topLayer = layers[0];
        for (var i = 1; i < layers.length; i++) {
            if (layers[i].index < topLayer.index) topLayer = layers[i];
        }
        sh.startTime = topLayer.inPoint;
        sh.inPoint = topLayer.inPoint;
        sh.outPoint = topLayer.outPoint;
        sh.moveBefore(topLayer);
    }
    app.endUndoGroup();
    return JSON.stringify({ success: true, message: "Shape created" });
}

function createText() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    app.beginUndoGroup("Text");
    var layers = getSelectedLayers();
    var t = comp.layers.addText("Text");
    t.transform.position.setValue([comp.width/2, comp.height/2]);
    if (layers.length > 0) {
        var topLayer = layers[0];
        for (var i = 1; i < layers.length; i++) {
            if (layers[i].index < topLayer.index) topLayer = layers[i];
        }
        t.startTime = topLayer.inPoint;
        t.inPoint = topLayer.inPoint;
        t.outPoint = topLayer.outPoint;
        t.moveBefore(topLayer);
    }
    app.endUndoGroup();
    return JSON.stringify({ success: true, message: "Text created" });
}

function addFX(nm, mn) {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup(nm);
    try {
        for (var i = 0; i < layers.length; i++) layers[i].Effects.addProperty(mn);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: nm + " added" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function addFill() { return addFX("Fill", "ADBE Fill"); }
function addTint() { return addFX("Tint", "ADBE Tint"); }
function addBlur() { return addFX("Blur", "ADBE Gaussian Blur 2"); }
function addCurves() { return addFX("Drop Shadow", "ADBE Drop Shadow"); }
function addGlow() { return addFX("Deep Glow", "Deep Glow"); }
function addHueSat() { return addFX("Hue", "ADBE HUE SATURATION"); }

function getLayerEffectNames() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "Select a layer" });

    var effects = [];
    for (var i = 0; i < layers.length; i++) {
        var fx = layers[i].property("ADBE Effect Parade");
        if (!fx) continue;
        for (var j = 1; j <= fx.numProperties; j++) {
            var prop = fx.property(j);
            var mn = prop.matchName;
            var dn = prop.name;
            var dup = false;
            for (var k = 0; k < effects.length; k++) {
                if (effects[k].match === mn) { dup = true; break; }
            }
            if (!dup) effects.push({ display: dn, match: mn });
        }
    }

    if (effects.length === 0) return JSON.stringify({ success: false, message: "No effects on selected layers" });
    return JSON.stringify({ success: true, effects: effects });
}

function applyPresetFile(filePath) {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "Select a layer" });

    var file = new File(filePath);
    if (!file.exists) return JSON.stringify({ success: false, message: "Preset not found" });

    app.beginUndoGroup("Apply Preset");
    try {
        for (var i = 0; i < layers.length; i++) layers[i].applyPreset(file);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Preset applied" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function createCube(type) {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("Cube");
    try {
        for (var i = 0; i < layers.length; i++) genCube(comp, layers[i], type);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Cube created" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function scaleToCompSize() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("Scale");
    var n = 0;
    for (var i = 0; i < layers.length; i++) {
        var L = layers[i];
        var isCube    = L.name.indexOf("Cube Control")  != -1;
        var isSplit   = L.name.indexOf("Split Cube")    != -1;
        var isCrystal = L.name.indexOf("Crystal Cube")  != -1;
        var isCryst2  = L.name.indexOf("Crystal 2")     != -1;
        var isCryst3  = L.name.indexOf("Crystal 3")     != -1;
        var isCryst6  = L.name.indexOf("Crystal 4")     != -1;
        var is8Cube   = L.name.indexOf("8 Cube")        != -1;
        var isSpikes  = L.name.indexOf("Jaws")           != -1;
        var is4Cube   = L.name.indexOf("4 Cube")          != -1;
        var isPyramid = L.name.indexOf("Pyramid Control") != -1;
        if (!isCube && !isSplit && !isCrystal && !isCryst2 && !isCryst3 && !isCryst6 && !is8Cube && !isSpikes && !is4Cube && !isPyramid) continue;

        var ch = null;
        for (var j = 1; j <= comp.numLayers; j++) {
            var cl = comp.layer(j);
            if (cl.nullLayer) continue;
            if (cl.parent === L) { ch = cl; break; }
            if (cl.parent && cl.parent.parent === L) { ch = cl; break; }
        }
        if (!ch) continue;

        var ss = Math.max(ch.width, ch.height);
        var cs = Math.min(comp.width, comp.height);
        L.transform.scale.setValue([cs/ss*73.4, cs/ss*73.4, cs/ss*73.4]);
        n++;
    }
    app.endUndoGroup();
    return JSON.stringify({ success: n > 0, message: n > 0 ? "Scaled" : "Select Cube/Split Control" });
}

function centerAnchorOnHalfCube() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    app.beginUndoGroup("Center");
    var n = 0;
    for (var i = 0; i < layers.length; i++) {
        var L = layers[i];
        if (L.name.indexOf("Split Cube") != -1)   { n++; continue; }
        if (L.name.indexOf("Crystal Cube") != -1) { n++; continue; }
        if (L.name.indexOf("Crystal 2") != -1)    { n++; continue; }
        if (L.name.indexOf("Crystal 3") != -1)    { n++; continue; }
        if (L.name.indexOf("Crystal 4") != -1)    { n++; continue; }
        if (L.name.indexOf("8 Cube") != -1)       { n++; continue; }
        if (L.name.indexOf("4 Cube") != -1)       { n++; continue; }
        if (L.name.indexOf("Cube Control") == -1) continue;
        var ch = [];
        for (var j = 1; j <= comp.numLayers; j++) if (comp.layer(j).parent === L) ch.push(comp.layer(j));
        if (ch.length === 0) continue;
        var hasT=0,hasB=0,hasL=0,hasR=0,hasI=0;
        for (var k=0;k<ch.length;k++) {
            if(ch[k].name=="Top")hasT=1;if(ch[k].name=="Bottom")hasB=1;
            if(ch[k].name=="Left")hasL=1;if(ch[k].name=="Right")hasR=1;if(ch[k].name=="Inner")hasI=1;
        }
        if (!hasI) continue;
        var fr = ch[0]; for(var k=0;k<ch.length;k++) if(ch[k].name=="Front"){fr=ch[k];break;}
        var w=fr.width,h=fr.height,ox=0,oy=0;
        if(hasT&&!hasB)oy=-h/4;else if(hasB&&!hasT)oy=h/4;else if(hasL&&!hasR)ox=-w/4;else if(hasR&&!hasL)ox=w/4;
        var p=L.position.value,sc=L.scale.value[0]/100;
        L.position.setValue([p[0]+ox*sc,p[1]+oy*sc,p[2]]);
        for(var m=0;m<ch.length;m++){var cp=ch[m].position.value;ch[m].position.setValue([cp[0]-ox,cp[1]-oy,cp[2]]);}
        n++;
    }
    app.endUndoGroup();
    return JSON.stringify({ success: n > 0, message: n > 0 ? "Centered" : "Select Cube/Split Control" });
}

function genCube(comp, src, type) {
    var s = Math.min(comp.width, comp.height);
    var N = comp.layers.addNull();
    N.name = "Cube Control - " + src.name;
    N.threeDLayer = true;
    N.position.setValue([comp.width/2, comp.height/2, 0]);
    N.startTime = src.startTime;
    N.outPoint = src.outPoint;
    var a = [src.width/2, src.height/2];
    var cx = comp.width/2, cy = comp.height/2;
    var faces = [];

    if (type == "full") {
        faces.push(mkFace(src,"Front",a,[100,100,100],[cx,cy,s/2],0,0));
        faces.push(mkFace(src,"Back",a,[100,100,100],[cx,cy,-s/2],0,0));
        faces.push(mkFace(src,"Left",a,[100,100,100],[cx-s/2,cy,0],0,-90));
        faces.push(mkFace(src,"Right",a,[100,100,100],[cx+s/2,cy,0],0,90));
        faces.push(mkFace(src,"Top",a,[100,100,100],[cx,cy-s/2,0],90,0));
        faces.push(mkFace(src,"Bottom",a,[100,100,100],[cx,cy+s/2,0],-90,0));
    } else if (type == "halfVertUp") {
        faces.push(mkFaceM(src,"Front",a,[100,100,100],[cx,cy,s/2],0,0,1,s));
        faces.push(mkFaceM(src,"Back",a,[100,100,100],[cx,cy,-s/2],0,0,1,s));
        faces.push(mkFaceM(src,"Left",a,[100,100,100],[cx-s/2,cy,0],0,-90,1,s));
        faces.push(mkFaceM(src,"Right",a,[100,100,100],[cx+s/2,cy,0],0,90,1,s));
        faces.push(mkFace(src,"Top",a,[100,100,100],[cx,cy-s/2,0],90,0));
        faces.push(mkFace(src,"Inner",a,[100,100,100],[cx,cy,0],-90,0));
    } else if (type == "halfVertDown") {
        faces.push(mkFaceM(src,"Front",a,[100,100,100],[cx,cy,s/2],0,0,2,s));
        faces.push(mkFaceM(src,"Back",a,[100,100,100],[cx,cy,-s/2],0,0,2,s));
        faces.push(mkFaceM(src,"Left",a,[100,100,100],[cx-s/2,cy,0],0,-90,2,s));
        faces.push(mkFaceM(src,"Right",a,[100,100,100],[cx+s/2,cy,0],0,90,2,s));
        faces.push(mkFace(src,"Bottom",a,[100,100,100],[cx,cy+s/2,0],-90,0));
        faces.push(mkFace(src,"Inner",a,[100,100,100],[cx,cy,0],90,0));
    } else if (type == "halfHorzLeft") {
        faces.push(mkFaceM(src,"Front",a,[100,100,100],[cx,cy,s/2],0,0,3,s));
        faces.push(mkFaceM(src,"Back",a,[100,100,100],[cx,cy,-s/2],0,0,3,s));
        faces.push(mkFace(src,"Left",a,[100,100,100],[cx-s/2,cy,0],0,-90));
        faces.push(mkFace(src,"Inner",a,[100,100,100],[cx,cy,0],0,90));
        faces.push(mkFaceM(src,"Top",a,[100,100,100],[cx,cy-s/2,0],90,0,3,s));
        faces.push(mkFaceM(src,"Bottom",a,[100,100,100],[cx,cy+s/2,0],-90,0,3,s));
    } else if (type == "halfHorzRight") {
        faces.push(mkFaceM(src,"Front",a,[100,100,100],[cx,cy,s/2],0,0,4,s));
        faces.push(mkFaceM(src,"Back",a,[100,100,100],[cx,cy,-s/2],0,0,4,s));
        faces.push(mkFace(src,"Right",a,[100,100,100],[cx+s/2,cy,0],0,90));
        faces.push(mkFace(src,"Inner",a,[100,100,100],[cx,cy,0],0,-90));
        faces.push(mkFaceM(src,"Top",a,[100,100,100],[cx,cy-s/2,0],90,0,4,s));
        faces.push(mkFaceM(src,"Bottom",a,[100,100,100],[cx,cy+s/2,0],-90,0,4,s));
    }

    for (var i = 0; i < faces.length; i++) faces[i].parent = N;
    src.enabled = false;
}

function mkFace(src,nm,anc,sc,pos,rx,ry) {
    var f = src.duplicate();
    f.name = nm;
    f.transform.anchorPoint.setValue(anc);
    f.threeDLayer = true;
    f.transform.scale.setValue(sc);
    f.position.setValue(pos);
    if (rx !== 0) f.xRotation.setValue(rx);
    if (ry !== 0) f.yRotation.setValue(ry);
    return f;
}

function mkFaceM(src,nm,anc,sc,pos,rx,ry,mt,s) {
    var f = mkFace(src,nm,anc,sc,pos,rx,ry);
    var m = f.Masks.addProperty("Mask");
    var sh = new Shape();
    if (mt==1) sh.vertices=[[0,0],[s,0],[s,s/2],[0,s/2]];
    else if (mt==2) sh.vertices=[[0,s/2],[s,s/2],[s,s],[0,s]];
    else if (mt==3) sh.vertices=[[0,0],[s/2,0],[s/2,s],[0,s]];
    else if (mt==4) sh.vertices=[[s/2,0],[s,0],[s,s],[s/2,s]];
    sh.closed = true;
    m.property("maskShape").setValue(sh);
    return f;
}

function createSplit() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("Split Cube");
    try {
        for (var i = 0; i < layers.length; i++) genSplitCube(comp, layers[i]);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Split cube created" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function genSplitCube(comp, src) {
    var w   = src.width;
    var h   = src.height;
    var cx  = comp.width  / 2;
    var cy  = comp.height / 2;
    var gap = 0;

    var slabH = h / 3;
    var slabW = w;
    var slabD = h;
    var d     = slabD / 2;

    var faceSc = [100, 100, 100];
    var sideSc = [(slabD / slabW) * 100, 100, 100];
    var fullAnc = [w/2, h/2];

    var N = comp.layers.addNull();
    N.name = "Split Cube - " + src.name;
    N.threeDLayer = true;
    N.transform.position.setValue([cx, cy, 0]);
    N.startTime = src.startTime;
    N.inPoint   = src.inPoint;
    N.outPoint  = src.outPoint;

    var slabs = [
        { nm:"Top Split",    yComp: cy - h/3 - gap, ancY: h/6,   mask:[[0,0],    [w,0],    [w,h/3],    [0,h/3]]    },
        { nm:"Middle Split", yComp: cy,             ancY: h/2,   mask:[[0,h/3],  [w,h/3],  [w,2*h/3],  [0,2*h/3]]  },
        { nm:"Bottom Split", yComp: cy + h/3 + gap, ancY: 5*h/6, mask:[[0,2*h/3],[w,2*h/3],[w,h],      [0,h]]      }
    ];

    var slabNulls = [];

    for (var i = 0; i < slabs.length; i++) {
        var sl  = slabs[i];
        var anc = [w/2, sl.ancY];

        var sN = comp.layers.addNull();
        sN.name = sl.nm;
        sN.threeDLayer = true;
        sN.transform.position.setValue([cx, sl.yComp, 0]);
        sN.startTime = src.startTime;
        sN.inPoint   = src.inPoint;
        sN.outPoint  = src.outPoint;

        var front = mkSplitFace(src, sl.nm+" Front",  anc, [cx,           sl.yComp,            -d],   0,   0, faceSc, sl.mask);
        var back  = mkSplitFace(src, sl.nm+" Back",   anc, [cx,           sl.yComp,             d],   0, 180, faceSc, sl.mask);
        var top   = mkSplitFace(src, sl.nm+" Top",    fullAnc, [cx,       sl.yComp - slabH/2,   0],  90,   0, faceSc, null);
        var bot   = mkSplitFace(src, sl.nm+" Bottom", fullAnc, [cx,       sl.yComp + slabH/2,   0], -90,   0, faceSc, null);
        var left  = mkSplitFace(src, sl.nm+" Left",   anc, [cx - slabW/2, sl.yComp,             0],   0, -90, sideSc, sl.mask);
        var right = mkSplitFace(src, sl.nm+" Right",  anc, [cx + slabW/2, sl.yComp,             0],   0,  90, sideSc, sl.mask);

        front.parent = sN;
        back.parent  = sN;
        top.parent   = sN;
        bot.parent   = sN;
        left.parent  = sN;
        right.parent = sN;
        sN.parent    = N;

        slabNulls.push(sN);
    }

    src.enabled = false;

    N.moveToBeginning();
    for (var k = 0; k < slabNulls.length; k++) {
        slabNulls[k].moveAfter(k === 0 ? N : slabNulls[k - 1]);
    }
}

function mkSplitFace(src, name, anchor, pos, rx, ry, scale, maskVerts) {
    var f = src.duplicate();
    f.name = name;
    f.threeDLayer = true;
    f.transform.anchorPoint.setValue(anchor);
    f.transform.scale.setValue(scale);
    f.transform.position.setValue(pos);
    if (rx !== 0) f.xRotation.setValue(rx);
    if (ry !== 0) f.yRotation.setValue(ry);

    if (maskVerts) {
        var m  = f.Masks.addProperty("Mask");
        var sh = new Shape();
        sh.vertices = maskVerts;
        sh.closed   = true;
        m.property("maskShape").setValue(sh);
    }

    return f;
}

function createCrystal() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("Crystal Cube");
    try {
        for (var i = 0; i < layers.length; i++) genCrystalCube(comp, layers[i]);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Crystal cube created" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function genCrystalCube(comp, src) {
    var s  = Math.min(comp.width, comp.height);
    var w  = src.width;
    var h  = src.height;
    var cx = comp.width  / 2;
    var cy = comp.height / 2;
    var anc = [w/2, h/2];

    var faceSc  = [100, 100, 100];
    var slantSc = [100/Math.SQRT2, 100, 100];

    var N = comp.layers.addNull();
    N.name = "Crystal Cube - " + src.name;
    N.threeDLayer = true;
    N.transform.position.setValue([cx, cy, 0]);
    N.startTime = src.startTime;
    N.inPoint   = src.inPoint;
    N.outPoint  = src.outPoint;

    var triT = [[0,0], [w,0], [w/2,h/2]];
    var triR = [[w,0], [w,h], [w/2,h/2]];
    var triB = [[w,h], [0,h], [w/2,h/2]];
    var triL = [[0,h], [0,0], [w/2,h/2]];

    var shards = [
        {
            tag: "Top", mask: triT,
            centroid: [cx,         cy - s/3, 0],
            outer: { pos: [cx,       cy - s/2, 0], rx:  90, ry:   0 },
            sA:    { nm: "Left Slant",  pos: [cx - s/4, cy - s/4, 0], rx: 90, ry:   45 },
            sB:    { nm: "Right Slant", pos: [cx + s/4, cy - s/4, 0], rx: 90, ry:  -45 }
        },
        {
            tag: "Right", mask: triR,
            centroid: [cx + s/3,   cy,       0],
            outer: { pos: [cx + s/2, cy,       0], rx:   0, ry:  90 },
            sA:    { nm: "Top Slant",    pos: [cx + s/4, cy - s/4, 0], rx: 90, ry:  135 },
            sB:    { nm: "Bottom Slant", pos: [cx + s/4, cy + s/4, 0], rx: 90, ry:   45 }
        },
        {
            tag: "Bottom", mask: triB,
            centroid: [cx,         cy + s/3, 0],
            outer: { pos: [cx,       cy + s/2, 0], rx: -90, ry:   0 },
            sA:    { nm: "Left Slant",  pos: [cx - s/4, cy + s/4, 0], rx: 90, ry:  135 },
            sB:    { nm: "Right Slant", pos: [cx + s/4, cy + s/4, 0], rx: 90, ry: -135 }
        },
        {
            tag: "Left", mask: triL,
            centroid: [cx - s/3,   cy,       0],
            outer: { pos: [cx - s/2, cy,       0], rx:   0, ry: -90 },
            sA:    { nm: "Top Slant",    pos: [cx - s/4, cy - s/4, 0], rx: 90, ry: -135 },
            sB:    { nm: "Bottom Slant", pos: [cx - s/4, cy + s/4, 0], rx: 90, ry:  -45 }
        }
    ];

    var shardNulls = [];
    for (var i = 0; i < shards.length; i++) {
        var sh = shards[i];

        var sN = comp.layers.addNull();
        sN.name = sh.tag + " Shard";
        sN.threeDLayer = true;
        sN.transform.position.setValue(sh.centroid);
        sN.startTime = src.startTime;
        sN.inPoint   = src.inPoint;
        sN.outPoint  = src.outPoint;

        var front = mkCrystalFace(src, sh.tag + " Front", anc, faceSc,
                                  [cx, cy,  s/2], 0,   0, sh.mask);
        var back  = mkCrystalFace(src, sh.tag + " Back",  anc, [-faceSc[0], faceSc[1], faceSc[2]],
                                  [cx, cy, -s/2], 0, 180, sh.mask);
        var outer = mkCrystalFace(src, sh.tag + " Outer", anc, faceSc,
                                  sh.outer.pos, sh.outer.rx, sh.outer.ry, null);
        var slA   = mkCrystalFace(src, sh.tag + " " + sh.sA.nm, anc, slantSc,
                                  sh.sA.pos, sh.sA.rx, sh.sA.ry, null);
        var slB   = mkCrystalFace(src, sh.tag + " " + sh.sB.nm, anc, slantSc,
                                  sh.sB.pos, sh.sB.rx, sh.sB.ry, null);

        front.parent = sN;
        back.parent  = sN;
        outer.parent = sN;
        slA.parent   = sN;
        slB.parent   = sN;

        sN.parent = N;
        shardNulls.push(sN);
    }

    src.enabled = false;

    N.moveToBeginning();
    for (var k = 0; k < shardNulls.length; k++) {
        shardNulls[k].moveAfter(k === 0 ? N : shardNulls[k - 1]);
    }
}

function mkCrystalFace(src, nm, anc, sc, pos, rx, ry, maskVerts) {
    var f = src.duplicate();
    f.name = nm;
    f.threeDLayer = true;
    f.transform.anchorPoint.setValue(anc);
    f.transform.scale.setValue(sc);
    f.transform.position.setValue(pos);
    if (rx !== 0) f.xRotation.setValue(rx);
    if (ry !== 0) f.yRotation.setValue(ry);

    if (maskVerts) {
        var m  = f.Masks.addProperty("Mask");
        var sh = new Shape();
        sh.vertices = maskVerts;
        sh.closed   = true;
        m.property("maskShape").setValue(sh);
    }
    return f;
}

function createCrystal2() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("Crystal 2 Cube");
    try {
        for (var i = 0; i < layers.length; i++) genCrystal2Cube(comp, layers[i]);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Crystal 2 cube created" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function genCrystal2Cube(comp, src) {
    var s  = Math.min(comp.width, comp.height);
    var w  = src.width;
    var h  = src.height;
    var cx = comp.width  / 2;
    var cy = comp.height / 2;
    var anc = [w/2, h/2];

    var d = s / Math.SQRT2;
    var faceSc   = [100, 100, 100];
    var outerSc  = [100/Math.SQRT2, 100/Math.SQRT2, 100];
    var wallVSc  = [100/Math.SQRT2, 50, 100];
    var wallHSc  = [50, 100/Math.SQRT2, 100];

    var N = comp.layers.addNull();
    N.name = "Crystal 2 - " + src.name;
    N.threeDLayer = true;
    N.transform.position.setValue([cx, cy, 0]);
    N.startTime = src.startTime;
    N.inPoint   = src.inPoint;
    N.outPoint  = src.outPoint;

    var triTR = [[w/2,0], [w,h/2], [w/2,h/2]];
    var triBR = [[w,h/2], [w/2,h], [w/2,h/2]];
    var triBL = [[w/2,h], [0,h/2], [w/2,h/2]];
    var triTL = [[0,h/2], [w/2,0], [w/2,h/2]];

    var shards = [
        {
            tag: "TR", mask: triTR,
            centroid: [cx + s/6, cy - s/6, 0],
            outer: { pos: [cx + s/4, cy - s/4, 0], rx: 90, ry: 45 },
            sA:    { nm: "Vert Wall", pos: [cx, cy - s/4, 0], rx: 0, ry: 90 },
            sB:    { nm: "Horz Wall", pos: [cx + s/4, cy, 0], rx: 90, ry: 0 }
        },
        {
            tag: "BR", mask: triBR,
            centroid: [cx + s/6, cy + s/6, 0],
            outer: { pos: [cx + s/4, cy + s/4, 0], rx: -90, ry: 45 },
            sA:    { nm: "Vert Wall", pos: [cx, cy + s/4, 0], rx: 0, ry: 90 },
            sB:    { nm: "Horz Wall", pos: [cx + s/4, cy, 0], rx: -90, ry: 0 }
        },
        {
            tag: "BL", mask: triBL,
            centroid: [cx - s/6, cy + s/6, 0],
            outer: { pos: [cx - s/4, cy + s/4, 0], rx: -90, ry: -45 },
            sA:    { nm: "Vert Wall", pos: [cx, cy + s/4, 0], rx: 0, ry: -90 },
            sB:    { nm: "Horz Wall", pos: [cx - s/4, cy, 0], rx: -90, ry: 0 }
        },
        {
            tag: "TL", mask: triTL,
            centroid: [cx - s/6, cy - s/6, 0],
            outer: { pos: [cx - s/4, cy - s/4, 0], rx: 90, ry: -45 },
            sA:    { nm: "Vert Wall", pos: [cx, cy - s/4, 0], rx: 0, ry: -90 },
            sB:    { nm: "Horz Wall", pos: [cx - s/4, cy, 0], rx: 90, ry: 0 }
        }
    ];

    var shardNulls = [];
    for (var i = 0; i < shards.length; i++) {
        var sh = shards[i];

        var sN = comp.layers.addNull();
        sN.name = sh.tag + " Shard";
        sN.threeDLayer = true;
        sN.transform.position.setValue(sh.centroid);
        sN.startTime = src.startTime;
        sN.inPoint   = src.inPoint;
        sN.outPoint  = src.outPoint;

        var front = mkCrystalFace(src, sh.tag + " Front", anc, faceSc,
                                  [cx, cy,  d/2], 0,   0, sh.mask);
        var back  = mkCrystalFace(src, sh.tag + " Back",  anc, [-faceSc[0], faceSc[1], faceSc[2]],
                                  [cx, cy, -d/2], 0, 180, sh.mask);
        var outer = mkCrystalFace(src, sh.tag + " Outer", anc, outerSc,
                                  sh.outer.pos, sh.outer.rx, sh.outer.ry, null);
        var slA   = mkCrystalFace(src, sh.tag + " " + sh.sA.nm, anc, wallVSc,
                                  sh.sA.pos, sh.sA.rx, sh.sA.ry, null);
        var slB   = mkCrystalFace(src, sh.tag + " " + sh.sB.nm, anc, wallHSc,
                                  sh.sB.pos, sh.sB.rx, sh.sB.ry, null);

        front.parent = sN;
        back.parent  = sN;
        outer.parent = sN;
        slA.parent   = sN;
        slB.parent   = sN;

        sN.parent = N;
        shardNulls.push(sN);
    }

    src.enabled = false;

    N.moveToBeginning();
    for (var k = 0; k < shardNulls.length; k++) {
        shardNulls[k].moveAfter(k === 0 ? N : shardNulls[k - 1]);
    }
}

function createCrystal3() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("Crystal 3 Cube");
    try {
        for (var i = 0; i < layers.length; i++) genCrystal3Cube(comp, layers[i]);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Crystal 3 cube created" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function genCrystal3Cube(comp, src) {
    var s  = Math.min(comp.width, comp.height);
    var w  = src.width;
    var h  = src.height;
    var cx = comp.width  / 2;
    var cy = comp.height / 2;
    var anc = [w/2, h/2];

    var DEG = Math.PI / 180;
    var r  = s / 2;
    var rM = Math.min(w, h) / 2;

    var sin36 = Math.sin(36 * DEG);
    var cos36 = Math.cos(36 * DEG);
    var d = s * sin36;
    var dPct = sin36 * 100;

    var faceSc  = [100, 100, 100];
    var outerSc = [dPct, dPct, 100];
    var wallSc  = [50, dPct, 100];

    var N = comp.layers.addNull();
    N.name = "Crystal 3 - " + src.name;
    N.threeDLayer = true;
    N.transform.position.setValue([cx, cy, 0]);
    N.startTime = src.startTime;
    N.inPoint   = src.inPoint;
    N.outPoint  = src.outPoint;

    var sv = [];
    var cv = [];
    for (var v = 0; v < 5; v++) {
        var a = v * 72 * DEG;
        sv.push([w/2 + rM * Math.sin(a), h/2 - rM * Math.cos(a)]);
        cv.push([cx + r * Math.sin(a), cy - r * Math.cos(a)]);
    }

    var tags = ["Top", "Upper Right", "Lower Right", "Lower Left", "Upper Left"];
    var shardNulls = [];

    for (var i = 0; i < 5; i++) {
        var j = (i + 1) % 5;
        var tri = [[w/2, h/2], sv[i], sv[j]];

        var centX = (cx + cv[i][0] + cv[j][0]) / 3;
        var centY = (cy + cv[i][1] + cv[j][1]) / 3;

        var midA = (i * 72 + 36) * DEG;
        var oDist = r * cos36;
        var oPos = [cx + oDist * Math.sin(midA), cy - oDist * Math.cos(midA), 0];
        var oRy  = i * 72 + 36;

        var wAa = i * 72 * DEG;
        var wAPos = [cx + r/2 * Math.sin(wAa), cy - r/2 * Math.cos(wAa), 0];
        var wARy  = Math.atan2(Math.cos(wAa), -Math.sin(wAa)) / DEG;

        var wBa = j * 72 * DEG;
        var wBPos = [cx + r/2 * Math.sin(wBa), cy - r/2 * Math.cos(wBa), 0];
        var wBRy  = Math.atan2(-Math.cos(wBa), Math.sin(wBa)) / DEG;

        var sN = comp.layers.addNull();
        sN.name = tags[i] + " Shard";
        sN.threeDLayer = true;
        sN.transform.position.setValue([centX, centY, 0]);
        sN.startTime = src.startTime;
        sN.inPoint   = src.inPoint;
        sN.outPoint  = src.outPoint;

        var front = mkCrystalFace(src, tags[i] + " Front", anc, faceSc,
                                  [cx, cy, d/2], 0, 0, tri);
        var back  = mkCrystalFace(src, tags[i] + " Back", anc, [-faceSc[0], faceSc[1], faceSc[2]],
                                  [cx, cy, -d/2], 0, 180, tri);
        var outer = mkCrystalFace(src, tags[i] + " Outer", anc, outerSc,
                                  oPos, 90, oRy, null);
        var wA    = mkCrystalFace(src, tags[i] + " Left Inner", anc, wallSc,
                                  wAPos, 90, wARy, null);
        var wB    = mkCrystalFace(src, tags[i] + " Right Inner", anc, wallSc,
                                  wBPos, 90, wBRy, null);

        front.parent = sN;
        back.parent  = sN;
        outer.parent = sN;
        wA.parent    = sN;
        wB.parent    = sN;

        sN.parent = N;
        shardNulls.push(sN);
    }

    src.enabled = false;

    N.moveToBeginning();
    for (var k = 0; k < shardNulls.length; k++) {
        shardNulls[k].moveAfter(k === 0 ? N : shardNulls[k - 1]);
    }
}

function createCrystal4() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("Crystal 4");
    try {
        for (var i = 0; i < layers.length; i++) genCrystal4(comp, layers[i]);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Crystal 4 created" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function genCrystal4(comp, src) {
    var s  = Math.min(comp.width, comp.height);
    var w  = src.width;
    var h  = src.height;
    var cx = comp.width  / 2;
    var cy = comp.height / 2;
    var anc = [w/2, h/2];

    var DEG = Math.PI / 180;
    var r  = s / 2;
    var rM = Math.min(w, h) / 2;

    var sin30 = Math.sin(30 * DEG);
    var cos30 = Math.cos(30 * DEG);
    var d = s * sin30;
    var dPct = sin30 * 100;

    var faceSc  = [100, 100, 100];
    var outerSc = [dPct, dPct, 100];
    var wallSc  = [50, dPct, 100];

    var N = comp.layers.addNull();
    N.name = "Crystal 4 - " + src.name;
    N.threeDLayer = true;
    N.transform.position.setValue([cx, cy, 0]);
    N.startTime = src.startTime;
    N.inPoint   = src.inPoint;
    N.outPoint  = src.outPoint;

    var sv = [];
    var cv = [];
    for (var v = 0; v < 6; v++) {
        var a = v * 60 * DEG;
        sv.push([w/2 + rM * Math.sin(a), h/2 - rM * Math.cos(a)]);
        cv.push([cx + r * Math.sin(a), cy - r * Math.cos(a)]);
    }

    var tags = ["Top", "Upper Right", "Lower Right", "Bottom", "Lower Left", "Upper Left"];
    var shardNulls = [];

    for (var i = 0; i < 6; i++) {
        var j = (i + 1) % 6;
        var tri = [[w/2, h/2], sv[i], sv[j]];

        var centX = (cx + cv[i][0] + cv[j][0]) / 3;
        var centY = (cy + cv[i][1] + cv[j][1]) / 3;

        var midA = (i * 60 + 30) * DEG;
        var oDist = r * cos30;
        var oPos = [cx + oDist * Math.sin(midA), cy - oDist * Math.cos(midA), 0];
        var oRy  = i * 60 + 30;

        var wAa = i * 60 * DEG;
        var wAPos = [cx + r/2 * Math.sin(wAa), cy - r/2 * Math.cos(wAa), 0];
        var wARy  = Math.atan2(Math.cos(wAa), -Math.sin(wAa)) / DEG;

        var wBa = j * 60 * DEG;
        var wBPos = [cx + r/2 * Math.sin(wBa), cy - r/2 * Math.cos(wBa), 0];
        var wBRy  = Math.atan2(-Math.cos(wBa), Math.sin(wBa)) / DEG;

        var sN = comp.layers.addNull();
        sN.name = tags[i] + " Shard";
        sN.threeDLayer = true;
        sN.transform.position.setValue([centX, centY, 0]);
        sN.startTime = src.startTime;
        sN.inPoint   = src.inPoint;
        sN.outPoint  = src.outPoint;

        var front = mkCrystalFace(src, tags[i] + " Front", anc, faceSc,
                                  [cx, cy, d/2], 0, 0, tri);
        var back  = mkCrystalFace(src, tags[i] + " Back", anc, [-faceSc[0], faceSc[1], faceSc[2]],
                                  [cx, cy, -d/2], 0, 180, tri);
        var outer = mkCrystalFace(src, tags[i] + " Outer", anc, outerSc,
                                  oPos, 90, oRy, null);
        var wA    = mkCrystalFace(src, tags[i] + " Left Inner", anc, wallSc,
                                  wAPos, 90, wARy, null);
        var wB    = mkCrystalFace(src, tags[i] + " Right Inner", anc, wallSc,
                                  wBPos, 90, wBRy, null);

        front.parent = sN;
        back.parent  = sN;
        outer.parent = sN;
        wA.parent    = sN;
        wB.parent    = sN;

        sN.parent = N;
        shardNulls.push(sN);
    }

    src.enabled = false;

    N.moveToBeginning();
    for (var k = 0; k < shardNulls.length; k++) {
        shardNulls[k].moveAfter(k === 0 ? N : shardNulls[k - 1]);
    }
}

function create8Cube() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("8 Cube");
    try {
        for (var i = 0; i < layers.length; i++) gen8Cube(comp, layers[i]);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "8 Cube created" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function gen8Cube(comp, src) {
    var s  = Math.min(comp.width, comp.height);
    var w  = src.width;
    var h  = src.height;
    var cx = comp.width  / 2;
    var cy = comp.height / 2;
    var d  = s / 2;

    var N = comp.layers.addNull();
    N.name = "8 Cube - " + src.name;
    N.threeDLayer = true;
    N.transform.position.setValue([cx, cy, 0]);
    N.startTime = src.startTime;
    N.inPoint   = src.inPoint;
    N.outPoint  = src.outPoint;

    function dMask(col, row) {
        return {
            mask: [[col*d, row*d], [(col+1)*d, row*d], [(col+1)*d, (row+1)*d], [col*d, (row+1)*d]],
            anc:  [col*d + d/2, row*d + d/2]
        };
    }

    var xyPos = [
        { tag: "TL", ox: -s/4, oy: -s/4, sx: 0, sy: 0 },
        { tag: "TR", ox:  s/4, oy: -s/4, sx: 1, sy: 0 },
        { tag: "BL", ox: -s/4, oy:  s/4, sx: 0, sy: 1 },
        { tag: "BR", ox:  s/4, oy:  s/4, sx: 1, sy: 1 }
    ];

    var zRows = [
        { suffix: "F", zOff: -d/2, near: 0 },
        { suffix: "B", zOff:  d/2, near: 1 }
    ];

    var cubeNulls = [];

    for (var r = 0; r < zRows.length; r++) {
        var row = zRows[r];
        for (var i = 0; i < xyPos.length; i++) {
            var p  = xyPos[i];
            var qx = cx + p.ox;
            var qy = cy + p.oy;
            var qz = row.zOff;

            var cN = comp.layers.addNull();
            cN.name = p.tag + " " + row.suffix;
            cN.threeDLayer = true;
            cN.transform.position.setValue([qx, qy, qz]);
            cN.startTime = src.startTime;
            cN.inPoint   = src.inPoint;
            cN.outPoint  = src.outPoint;

            var fb  = dMask(p.sx, p.sy);
            var lf  = dMask(row.near, p.sy);
            var rf  = dMask(1 - row.near, p.sy);
            var tf  = dMask(p.sx, row.near);
            var bf  = dMask(p.sx, 1 - row.near);

            var faces = [
                { nm: "Front",  pos: [qx,       qy,       qz + d/2], rx:   0, ry:   0, mask: fb.mask, anc: fb.anc },
                { nm: "Back",   pos: [qx,       qy,       qz - d/2], rx:   0, ry:   0, mask: fb.mask, anc: fb.anc },
                { nm: "Left",   pos: [qx - d/2, qy,       qz      ], rx:   0, ry: -90, mask: lf.mask, anc: lf.anc },
                { nm: "Right",  pos: [qx + d/2, qy,       qz      ], rx:   0, ry:  90, mask: rf.mask, anc: rf.anc },
                { nm: "Top",    pos: [qx,       qy - d/2, qz      ], rx:  90, ry:   0, mask: tf.mask, anc: tf.anc },
                { nm: "Bottom", pos: [qx,       qy + d/2, qz      ], rx: -90, ry:   0, mask: bf.mask, anc: bf.anc }
            ];

            for (var j = 0; j < faces.length; j++) {
                var fd = faces[j];
                var f = src.duplicate();
                f.name = fd.nm;
                f.threeDLayer = true;
                f.transform.anchorPoint.setValue(fd.anc);
                f.transform.scale.setValue([100, 100, 100]);
                f.transform.position.setValue(fd.pos);
                if (fd.rx !== 0) f.xRotation.setValue(fd.rx);
                if (fd.ry !== 0) f.yRotation.setValue(fd.ry);

                var mk = f.Masks.addProperty("Mask");
                var sh = new Shape();
                sh.vertices = fd.mask;
                sh.closed = true;
                mk.property("maskShape").setValue(sh);

                f.parent = cN;
            }

            cN.parent = N;
            cubeNulls.push(cN);
        }
    }

    src.enabled = false;

    N.moveToBeginning();
    for (var k = 0; k < cubeNulls.length; k++) {
        cubeNulls[k].moveAfter(k === 0 ? N : cubeNulls[k - 1]);
    }
}

function unlinkSelectedPrecomp(suffix, autoRename) {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("Unlink");
    try {
        var L = layers[0];
        if (!L.source || !(L.source instanceof CompItem)) return JSON.stringify({ success: false, message: "Not precomp" });
        var nc = L.source.duplicate();
        if (autoRename) nc.name = L.source.name + suffix;
        L.replaceSource(nc, false);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Unlinked" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function unlinkAllSelected(suffix, autoRename) {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("Unlink All");
    var n = 0;
    for (var i = 0; i < layers.length; i++) {
        var L = layers[i];
        if (L.source && L.source instanceof CompItem) {
            var nc = L.source.duplicate();
            if (autoRename) nc.name = L.source.name + suffix;
            L.replaceSource(nc, false);
            n++;
        }
    }
    app.endUndoGroup();
    return JSON.stringify({ success: n > 0, message: n > 0 ? "Unlinked " + n : "No precomps" });
}

function applyMusicEffects(speed, volume) {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "Select a layer" });

    app.beginUndoGroup("Music Effects");
    try {
        for (var i = 0; i < layers.length; i++) {
            var L = layers[i];

            if (speed !== 1.0) {
                L.stretch = 100 / speed;
            }

            if (volume !== 0) {
                try {
                    var audioProp = L.property("ADBE Audio Group").property("ADBE Audio Levels");
                    if (audioProp) {
                        audioProp.setValue([volume, volume]);
                    }
                } catch(ve) {}
            }
        }
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Effects applied" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function createJawsCube() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("Jaws Cube");
    try {
        for (var i = 0; i < layers.length; i++) genJawsCube(comp, layers[i]);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Jaws cube created" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function genJawsCube(comp, src) {
    var s = Math.min(comp.width, comp.height);
    var cx = comp.width / 2;
    var cy = comp.height / 2;
    var a = [src.width / 2, src.height / 2];
    var w = src.width;
    var h = src.height;

    var NB = comp.layers.addNull();
    NB.name = "Bottom";
    NB.threeDLayer = true;
    NB.position.setValue([cx, cy, 0]);
    NB.startTime = src.startTime;
    NB.inPoint = src.inPoint;
    NB.outPoint = src.outPoint;

    var NT = comp.layers.addNull();
    NT.name = "Top";
    NT.threeDLayer = true;
    NT.position.setValue([cx, cy, 0]);
    NT.startTime = src.startTime;
    NT.inPoint = src.inPoint;
    NT.outPoint = src.outPoint;

    var N = comp.layers.addNull();
    N.name = "Jaws - " + src.name;
    N.threeDLayer = true;
    N.position.setValue([cx, cy, 0]);
    N.startTime = src.startTime;
    N.inPoint = src.inPoint;
    N.outPoint = src.outPoint;

    NT.parent = N;
    NB.parent = N;

    var numTeeth = 5;
    var spikeH = h * 0.08;
    var zigzag = [];
    for (var t = 0; t <= numTeeth * 2; t++) {
        var px = t * w / (numTeeth * 2);
        var py = (t % 2 === 0) ? h / 2 - spikeH : h / 2 + spikeH;
        zigzag.push([px, py]);
    }

    var sides = [
        ["Front",  [cx, cy, s/2],      0,   0],
        ["Back",   [cx, cy, -s/2],     0,   0],
        ["Left",   [cx - s/2, cy, 0],  0, -90],
        ["Right",  [cx + s/2, cy, 0],  0,  90]
    ];

    for (var i = 0; i < sides.length; i++) {
        var c = sides[i];
        var topF = mkFace(src, c[0] + " Top", a, [100,100,100], c[1], c[2], c[3]);
        topF.parent = NT;
        var topSh = new Shape();
        var tv = [[0, 0], [w, 0]];
        for (var t = zigzag.length - 1; t >= 0; t--) tv.push(zigzag[t]);
        topSh.vertices = tv;
        topSh.closed = true;
        var topM = topF.Masks.addProperty("Mask");
        topM.property("maskShape").setValue(topSh);

        var botF = mkFace(src, c[0] + " Bottom", a, [100,100,100], c[1], c[2], c[3]);
        botF.parent = NB;
        var botSh = new Shape();
        var bv = [];
        for (var t = 0; t < zigzag.length; t++) bv.push(zigzag[t]);
        bv.push([w, h]);
        bv.push([0, h]);
        botSh.vertices = bv;
        botSh.closed = true;
        var botM = botF.Masks.addProperty("Mask");
        botM.property("maskShape").setValue(botSh);
    }

    var topCap = mkFace(src, "Top", a, [100,100,100], [cx, cy - s/2, 0], 90, 0);
    topCap.parent = NT;
    var botCap = mkFace(src, "Bottom", a, [100,100,100], [cx, cy + s/2, 0], -90, 0);
    botCap.parent = NB;

    src.enabled = false;
}

function create4Cube() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("4 Cube");
    try {
        for (var i = 0; i < layers.length; i++) gen4Cube(comp, layers[i]);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "4 Cube created" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function gen4Cube(comp, src) {
    var s  = Math.min(comp.width, comp.height);
    var h2 = s / 2;
    var w  = src.width;
    var h  = src.height;
    var hw = w / 2;
    var hh = h / 2;
    var cx = comp.width  / 2;
    var cy = comp.height / 2;
    var sc = [(s / w) * 100, (s / h) * 100, 100];

    var N = comp.layers.addNull();
    N.name = "4 Cube - " + src.name;
    N.threeDLayer = true;
    N.transform.position.setValue([cx, cy, 0]);
    N.startTime = src.startTime;
    N.inPoint   = src.inPoint;
    N.outPoint  = src.outPoint;

    var quads = [
        { tag: "TL", col: 0, row: 0, ox: -s/4, oy: -s/4 },
        { tag: "TR", col: 1, row: 0, ox:  s/4, oy: -s/4 },
        { tag: "BL", col: 0, row: 1, ox: -s/4, oy:  s/4 },
        { tag: "BR", col: 1, row: 1, ox:  s/4, oy:  s/4 }
    ];

    var cubeNulls = [];

    for (var i = 0; i < quads.length; i++) {
        var q  = quads[i];
        var qx = cx + q.ox;
        var qy = cy + q.oy;

        var cN = comp.layers.addNull();
        cN.name = q.tag;
        cN.threeDLayer = true;
        cN.transform.position.setValue([qx, qy, 0]);
        cN.startTime = src.startTime;
        cN.inPoint   = src.inPoint;
        cN.outPoint  = src.outPoint;

        var fbMask = [[q.col*hw, q.row*hh], [(q.col+1)*hw, q.row*hh], [(q.col+1)*hw, (q.row+1)*hh], [q.col*hw, (q.row+1)*hh]];
        var fbAnc  = [q.col*hw + hw/2, q.row*hh + hh/2];

        var lrMask = [[0, q.row*hh], [hw/2, q.row*hh], [hw/2, (q.row+1)*hh], [0, (q.row+1)*hh]];
        var lrAnc  = [hw/4, q.row*hh + hh/2];

        var tbMask = [[q.col*hw, 0], [(q.col+1)*hw, 0], [(q.col+1)*hw, hh/2], [q.col*hw, hh/2]];
        var tbAnc  = [q.col*hw + hw/2, hh/4];

        var faces = [
            { nm: "Front",  pos: [qx,        qy,        h2/4], rx:   0, ry:   0, mask: fbMask, anc: fbAnc },
            { nm: "Back",   pos: [qx,        qy,       -h2/4], rx:   0, ry:   0, mask: fbMask, anc: fbAnc },
            { nm: "Left",   pos: [qx - h2/2, qy,           0], rx:   0, ry: -90, mask: lrMask, anc: lrAnc },
            { nm: "Right",  pos: [qx + h2/2, qy,           0], rx:   0, ry:  90, mask: lrMask, anc: lrAnc },
            { nm: "Top",    pos: [qx,        qy - h2/2,    0], rx:  90, ry:   0, mask: tbMask, anc: tbAnc },
            { nm: "Bottom", pos: [qx,        qy + h2/2,    0], rx: -90, ry:   0, mask: tbMask, anc: tbAnc }
        ];

        for (var j = 0; j < faces.length; j++) {
            var fd = faces[j];
            var f = src.duplicate();
            f.name = fd.nm;
            f.threeDLayer = true;
            f.transform.anchorPoint.setValue(fd.anc);
            f.transform.scale.setValue(sc);
            f.transform.position.setValue(fd.pos);
            if (fd.rx !== 0) f.xRotation.setValue(fd.rx);
            if (fd.ry !== 0) f.yRotation.setValue(fd.ry);
            var mk = f.Masks.addProperty("Mask");
            var sh = new Shape();
            sh.vertices = fd.mask;
            sh.closed = true;
            mk.property("maskShape").setValue(sh);
            f.parent = cN;
        }

        cN.parent = N;
        cubeNulls.push(cN);
    }

    src.enabled = false;

    N.moveToBeginning();
    for (var k = 0; k < cubeNulls.length; k++) {
        cubeNulls[k].moveAfter(k === 0 ? N : cubeNulls[k - 1]);
    }
}

function createPyramid() {
    var comp = getActiveComp();
    if (!comp) return JSON.stringify({ success: false, message: "No comp" });
    var layers = getSelectedLayers();
    if (layers.length === 0) return JSON.stringify({ success: false, message: "No layers" });
    app.beginUndoGroup("Pyramid");
    try {
        for (var i = 0; i < layers.length; i++) genPyramid(comp, layers[i]);
        app.endUndoGroup();
        return JSON.stringify({ success: true, message: "Pyramid created" });
    } catch(e) {
        app.endUndoGroup();
        return JSON.stringify({ success: false, message: e.toString() });
    }
}

function genPyramid(comp, src) {
    var s  = Math.min(comp.width, comp.height);
    var w  = src.width;
    var h  = src.height;
    var cx = comp.width  / 2;
    var cy = comp.height / 2;

    var N = comp.layers.addNull();
    N.name = "Pyramid Control - " + src.name;
    N.threeDLayer = true;
    N.transform.position.setValue([cx, cy, 0]);
    N.startTime = src.startTime;
    N.inPoint   = src.inPoint;
    N.outPoint  = src.outPoint;

    var slantDeg = Math.atan(0.5) * 180 / Math.PI;
    var slantH   = s * Math.sqrt(5) / 2;
    var faceSc   = slantH / h * 100;
    var maskBase = s * h / slantH;
    var trimX    = Math.max(0, (w - maskBase) / 2);
    var triMask  = [[trimX, h], [w - trimX, h], [w / 2, 0]];
    var ancSide  = [w / 2, h];
    var sc       = [faceSc, faceSc, faceSc];

    var base  = mkFace(src, "Base", [w/2, h/2], [100,100,100], [cx, cy + s/2, 0], -90, 0);
    var front = mkPyramidSide(src, "Front", ancSide, sc, [cx,       cy + s/2,  s/2], slantDeg, 0,    triMask);
    var back  = mkPyramidSide(src, "Back",  ancSide, sc, [cx,       cy + s/2, -s/2], slantDeg, 180,  triMask);
    var left  = mkPyramidSide(src, "Left",  ancSide, sc, [cx - s/2, cy + s/2,    0], slantDeg, -90,  triMask);
    var right = mkPyramidSide(src, "Right", ancSide, sc, [cx + s/2, cy + s/2,    0], slantDeg,  90,  triMask);

    base.parent  = N;
    front.parent = N;
    back.parent  = N;
    left.parent  = N;
    right.parent = N;

    src.enabled = false;
}

function mkPyramidSide(src, nm, anc, sc, pos, slant, facing, maskVerts) {
    var f = src.duplicate();
    f.name = nm;
    f.threeDLayer = true;
    f.transform.anchorPoint.setValue(anc);
    f.transform.scale.setValue(sc);
    f.transform.position.setValue(pos);
    f.transform.orientation.setValue([0, facing, 0]);
    if (slant !== 0) f.xRotation.setValue(slant);
    if (maskVerts) {
        var m  = f.Masks.addProperty("Mask");
        var sh = new Shape();
        sh.vertices = maskVerts;
        sh.closed   = true;
        m.property("maskShape").setValue(sh);
    }
    return f;
}

function importAudioFile(filePath) {
    try {
        var file = new File(filePath);
        if (!file.exists) return JSON.stringify({ success: false, message: "File not found" });
        var importOptions = new ImportOptions(file);
        var item = app.project.importFile(importOptions);
        var comp = getActiveComp();
        if (comp) {
            comp.layers.add(item);
            return JSON.stringify({ success: true, message: "Imported: " + item.name });
        }
        return JSON.stringify({ success: true, message: "Imported to project: " + item.name });
    } catch(e) {
        return JSON.stringify({ success: false, message: e.toString() });
    }
}
