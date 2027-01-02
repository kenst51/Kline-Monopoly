import * as THREE from 'three';

// An original miniature streetscape. Repeated walls/windows are batched so the
// extra scenery costs three draws rather than one draw per balcony or shutter.
export function buildSaigonQuarter(width, depth, night) {
    const root = new THREE.Group();
    root.name = 'saigon_market_quarter';
    root.position.set(0, 0.54, -depth * 0.3);
    root.scale.setScalar(Math.min(1, width / 22, depth / 22));
    const walls = [], roofs = [], windows = [];
    const box = (list, x,y,z, sx,sy,sz,color) => list.push({x,y,z,sx,sy,sz,color});
    box(walls,0,0,0,11.5,0.1,2.5,'#d7c8a9');
    box(walls,0,0.07,1.05,11.5,0.05,0.25,'#f4e6c9');
    const palette = ['#dfaa80','#b9c9ac','#f0d08e','#c5d7d9'];
    [-4.3,-2.6,2.6,4.3].forEach((x,i) => {
        const h=1.65+(i%2)*0.38;
        box(walls,x,h/2,0,1.45,h,1.2,palette[i]);
        box(walls,x,h+0.08,0,1.58,0.16,1.35,'#f4e6c9');
        box(roofs,x,h+0.36,0,1.18,0.6,0.98,'#b86c50');
        box(walls,x,0.52,0.75,1.55,0.12,0.5,i%2?'#5e8c76':'#cf875d');
        for (const dx of [-0.39,0.39]) {
            box(windows,x+dx,h*0.7,0.61,0.27,0.46,0.03,night?'#ffe0a1':'#466e73');
            box(walls,x+dx,0.25,0.92,0.07,0.5,0.07,'#ebd7b1');
        }
        box(windows,x,0.27,0.61,0.34,0.42,0.03,night?'#ffe0a1':'#466e73');
    });
    // Low market hall with a clock tower: a local silhouette, not a replica asset.
    box(walls,0,0.5,0,2.9,1,1.4,'#e9cd8b');
    box(roofs,0,1.25,0,2.25,0.58,1.25,'#b76b4d');
    box(walls,0,1.7,0,0.8,2.0,0.75,'#f4dca5');
    box(roofs,0,2.95,0,0.72,0.55,0.67,'#b76b4d');
    for (const x of [-1,0,1]) box(windows,x,0.3,0.72,0.45,0.52,0.035,night?'#ffe0a1':'#466e73');
    box(windows,0,2.2,0.39,0.48,0.48,0.04,'#fff4d6');
    box(walls,0,2.26,0.42,0.035,0.2,0.025,'#40595b');
    box(walls,0.07,2.18,0.42,0.16,0.035,0.025,'#40595b');
    for (const [items,geo,emissive] of [
        [walls,new THREE.BoxGeometry(1,1,1),false],
        [roofs,new THREE.ConeGeometry(1,1,4),false],
        [windows,new THREE.BoxGeometry(1,1,1),true]
    ]) {
        const mat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:emissive?0.5:0.85,
            emissive:emissive&&night?0xffbd65:0x000000,emissiveIntensity:0.45});
        const mesh=new THREE.InstancedMesh(geo,mat,items.length);
        const dummy=new THREE.Object3D();
        items.forEach((p,i)=>{
            dummy.position.set(p.x,p.y,p.z);dummy.scale.set(p.sx,p.sy,p.sz);
            dummy.rotation.y=geo.type==='ConeGeometry'?Math.PI/4:0;
            dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
            mesh.setColorAt(i,new THREE.Color(p.color));
        });
        mesh.castShadow=!emissive;mesh.receiveShadow=true;
        root.add(mesh);
    }
    return root;
}
