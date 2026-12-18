import { BackSide, Color, DepthTexture, DoubleSide, FrontSide, Material, Matrix4, Mesh, MeshDepthMaterial, MeshStandardMaterial, NearestFilter, NoBlending, Object3D, PerspectiveCamera, RGBADepthPacking, Scene, SpotLight, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget } from 'three';

/** Every local lamp owns a fixed atlas tile; camera movement never reallocates shadows. */
export class PersistentSpotShadows {
  private readonly size=512;
  private readonly columns=8;
  private readonly target:WebGLRenderTarget;
  private readonly fabricTarget:WebGLRenderTarget;
  private readonly fabricMaterials=new Map<Material,MeshDepthMaterial>();
  private readonly dirty=new Set<number>();
  private readonly depthMaterials=new Map<Material,MeshDepthMaterial>();
  private readonly hooked=new Map<MeshStandardMaterial,{before:MeshStandardMaterial['onBeforeCompile'];key:MeshStandardMaterial['customProgramCacheKey'];render:MeshStandardMaterial['onBeforeRender']}>();
  private readonly uniforms:{spotAtlas:{value:WebGLRenderTarget['texture']};fabricAtlas:{value:WebGLRenderTarget['texture']};spotAtlasMatrix:{value:Matrix4[]};spotAtlasTile:{value:Vector4[]};spotAtlasLightPosition:{value:Vector3[]};spotAtlasTexel:{value:Vector2};spotViewToWorld:{value:Matrix4}};

  constructor(private readonly renderer:WebGLRenderer,private readonly scene:Scene,private readonly lights:SpotLight[]){
    const rows=Math.ceil(lights.length/this.columns);
    const depth=new DepthTexture(this.columns*this.size,rows*this.size,UnsignedIntType);depth.minFilter=depth.magFilter=NearestFilter;
    this.target=new WebGLRenderTarget(this.columns*this.size,rows*this.size,{minFilter:NearestFilter,magFilter:NearestFilter,stencilBuffer:false,depthTexture:depth});
    this.target.texture.name='Persistent local spotlight shadow atlas';
    this.fabricTarget=new WebGLRenderTarget(this.target.width,this.target.height,{minFilter:NearestFilter,magFilter:NearestFilter,stencilBuffer:false});
    this.uniforms={spotAtlas:{value:depth},fabricAtlas:{value:this.fabricTarget.texture},spotAtlasMatrix:{value:lights.map(()=>new Matrix4())},spotAtlasTile:{value:lights.map((l,i)=>l.userData.castsShadow?new Vector4((i%this.columns)/this.columns,Math.floor(i/this.columns)/rows,1/this.columns,1/rows):new Vector4())},spotAtlasLightPosition:{value:lights.map(l=>l.position.clone())},spotAtlasTexel:{value:new Vector2(1/this.target.width,1/this.target.height)},spotViewToWorld:{value:new Matrix4()}};
    lights.forEach((l,i)=>{l.castShadow=false;if(l.userData.castsShadow)this.dirty.add(i);});
    scene.traverse(o=>{if(o instanceof Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m instanceof MeshStandardMaterial)this.hook(m);});
  }

  private hook(material:MeshStandardMaterial):void {
    if(this.hooked.has(material))return;
    const before=material.onBeforeCompile,key=material.customProgramCacheKey,render=material.onBeforeRender;
    this.hooked.set(material,{before,key,render});
    const uniforms=this.uniforms,count=this.lights.length;
    material.onBeforeRender=(renderer,scene,camera,geometry,object,group)=>{uniforms.spotViewToWorld.value.copy(camera.matrixWorld);render.call(material,renderer,scene,camera,geometry,object,group);};
    material.onBeforeCompile=(shader,renderer)=>{
      before.call(material,shader,renderer);Object.assign(shader.uniforms,uniforms);
      shader.defines={...shader.defines,USE_PERSISTENT_SPOT_ATLAS:1};
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        #if NUM_SPOT_LIGHTS > 0
        uniform sampler2D spotAtlas;
        uniform sampler2D fabricAtlas;
        uniform mat4 spotAtlasMatrix[${count}],spotViewToWorld;
        uniform vec4 spotAtlasTile[${count}];
        uniform vec3 spotAtlasLightPosition[${count}];
        uniform vec2 spotAtlasTexel;
        float persistentSpotVisibility(int index,vec3 viewPosition,vec3 viewNormal){
          vec4 tile=spotAtlasTile[index];if(tile.z==0.0)return 1.0;
          vec3 worldPosition=(spotViewToWorld*vec4(viewPosition,1.0)).xyz;
          vec3 worldNormal=normalize(mat3(spotViewToWorld)*viewNormal);
          if(dot(worldNormal,spotAtlasLightPosition[index]-worldPosition)<0.0)worldNormal=-worldNormal;
          vec4 projected=spotAtlasMatrix[index]*vec4(worldPosition+worldNormal*.004,1.0);
          if(projected.w<=0.0)return 1.0;
          vec3 q=projected.xyz/projected.w;
          if(any(lessThan(q,vec3(0.0)))||any(greaterThan(q,vec3(1.0))))return 1.0;
          vec2 uv=tile.xy+q.xy*tile.zw;
          uv=clamp(uv,tile.xy+spotAtlasTexel,tile.xy+tile.zw-spotAtlasTexel);
          // Explicit LOD avoids undefined derivatives inside the spotlight loop.
          vec2 d=spotAtlasTexel*.5;
          vec4 depths=vec4(textureLod(spotAtlas,uv+vec2(-d.x,-d.y),0.0).r,textureLod(spotAtlas,uv+vec2(d.x,-d.y),0.0).r,textureLod(spotAtlas,uv+vec2(-d.x,d.y),0.0).r,textureLod(spotAtlas,uv+d,0.0).r);
          float solidVisibility=dot(step(vec4(q.z-.00008),depths),vec4(.25));
          // Fabric is a continuous attenuator, never a stochastic discard mask.
          // A broad, deterministic tent produces a soft penumbra without noise.
          float fabricVisibility=0.0;
          for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
            vec2 sampleUV=clamp(uv+vec2(float(x),float(y))*spotAtlasTexel*1.5,tile.xy+spotAtlasTexel,tile.xy+tile.zw-spotAtlasTexel);
            vec4 fabric=textureLod(fabricAtlas,sampleUV,0.0);
            float fabricDepth=dot(fabric.rgb,vec3(255.0/256.0,255.0/65536.0,1.0/65536.0));
            float weight=float((3-abs(x))*(3-abs(y)))/81.0;
            fabricVisibility+=weight*(1.0-fabric.a*step(fabricDepth+.0002,q.z));
          }
          return solidVisibility*fabricVisibility;
        }
        #endif
      `);
    };
    material.customProgramCacheKey=()=>key.call(material)+'-persistent-spot-atlas-v1';material.needsUpdate=true;
  }

  private depth(source:Material):MeshDepthMaterial {
    let depth=this.depthMaterials.get(source);if(depth)return depth;
    const m=source as MeshStandardMaterial;
    depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking,blending:NoBlending,side:m.shadowSide??(m.side===DoubleSide?DoubleSide:m.side===FrontSide?BackSide:FrontSide),map:m.map,alphaMap:m.alphaMap,alphaTest:m.alphaTest,opacity:m.opacity});
    this.depthMaterials.set(source,depth);return depth;
  }

  private fabric(source:Material):MeshDepthMaterial {
    let material=this.fabricMaterials.get(source);if(material)return material;
    const opacity=Math.min(.65,(source.opacity??.4)*.6);
    material=new MeshDepthMaterial({depthPacking:RGBADepthPacking,side:DoubleSide,blending:NoBlending});
    material.onBeforeCompile=shader=>{source.userData.natureWindVertex?.(shader);shader.fragmentShader=shader.fragmentShader.replace('gl_FragColor = packDepthToRGBA( fragCoordZ );',`gl_FragColor = vec4(packDepthToRGB(fragCoordZ),${opacity.toFixed(4)});`);};
    material.customProgramCacheKey=()=>`continuous-fabric-shadow-${opacity}-${source.userData.natureWindVertex?source.uuid:0}`;
    this.fabricMaterials.set(source,material);return material;
  }

  refresh(objects:Object3D[]):void {
    // Streamed decorations must receive the same persistent shadows as startup meshes.
    for(const root of objects)root.traverse(o=>{if(o instanceof Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m instanceof MeshStandardMaterial)this.hook(m);});
    const centers=objects.map(o=>o.getWorldPosition(new Vector3()));
    this.lights.forEach((l,i)=>{if(l.userData.castsShadow&&centers.some(p=>p.distanceTo(l.position)<(l.distance||25)))this.dirty.add(i);});
  }

  update(camera:PerspectiveCamera):void {
    camera.updateMatrixWorld();this.uniforms.spotViewToWorld.value.copy(camera.matrixWorld);
    if(!this.dirty.size)return;
    const renderer=this.renderer,scene=this.scene,target=renderer.getRenderTarget(),background=scene.background,override=scene.overrideMaterial;
    const clear=renderer.getClearColor(new Color()),alpha=renderer.getClearAlpha(),auto=renderer.autoClear,shadow=renderer.shadowMap.enabled;
    const viewport=renderer.getViewport(new Vector4()),scissor=renderer.getScissor(new Vector4()),scissorTest=renderer.getScissorTest();
    const saved:{mesh:Mesh;material:Material|Material[];visible:boolean}[]=[];
    try{
      scene.updateMatrixWorld(true);
      scene.traverse(o=>{if(o instanceof Mesh){saved.push({mesh:o,material:o.material,visible:o.visible});if(!o.castShadow||(Array.isArray(o.material)?o.material:[o.material]).some(m=>m.userData.kind==='sheer')){o.visible=false;return;}
        if(o.customDepthMaterial)o.material=o.customDepthMaterial;
        else o.material=Array.isArray(o.material)?o.material.map(m=>this.depth(m)):this.depth(o.material);
      }});
      renderer.shadowMap.enabled=false;renderer.autoClear=false;scene.background=null;scene.overrideMaterial=null;renderer.setClearColor(0xffffff,1);
      this.target.scissorTest=true;
      for(const index of this.dirty){
        const light=this.lights[index];light.shadow.updateMatrices(light);
        this.uniforms.spotAtlasMatrix.value[index].copy(light.shadow.matrix);
        const x=(index%this.columns)*this.size,y=Math.floor(index/this.columns)*this.size;
        this.target.viewport.set(x,y,this.size,this.size);this.target.scissor.copy(this.target.viewport);
        renderer.setRenderTarget(this.target);renderer.clear(true,true,false);renderer.render(scene,light.shadow.camera);
      }
      // Render only sheer fabric into depth RGB + continuous optical opacity A.
      saved.forEach(s=>{const materials=Array.isArray(s.material)?s.material:[s.material];
        s.mesh.visible=s.visible&&s.mesh.castShadow&&materials.every(m=>m.userData.kind==='sheer');
        if(s.mesh.visible)s.mesh.material=Array.isArray(s.material)?materials.map(m=>this.fabric(m)):this.fabric(materials[0]);
      });
      renderer.setClearColor(0xffffff,0);this.fabricTarget.scissorTest=true;
      for(const index of this.dirty){
        const x=(index%this.columns)*this.size,y=Math.floor(index/this.columns)*this.size;
        this.fabricTarget.viewport.set(x,y,this.size,this.size);this.fabricTarget.scissor.copy(this.fabricTarget.viewport);
        renderer.setRenderTarget(this.fabricTarget);renderer.clear(true,true,false);renderer.render(scene,this.lights[index].shadow.camera);
      }
      this.dirty.clear();
    }finally{
      saved.forEach(s=>{s.mesh.material=s.material;s.mesh.visible=s.visible;});scene.background=background;scene.overrideMaterial=override;
      renderer.shadowMap.enabled=shadow;renderer.autoClear=auto;renderer.setRenderTarget(target);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);renderer.setClearColor(clear,alpha);
    }
  }
  get statistics(){return{method:'persistent camera-independent spotlight atlas',lights:this.lights.length,shadowed:this.lights.filter(l=>l.userData.castsShadow).length,tileSize:this.size,atlasSize:[this.target.width,this.target.height],pending:this.dirty.size};}
  dispose():void{this.hooked.forEach((h,m)=>{m.onBeforeCompile=h.before;m.customProgramCacheKey=h.key;m.onBeforeRender=h.render;m.needsUpdate=true;});this.depthMaterials.forEach(m=>m.dispose());this.fabricMaterials.forEach(m=>m.dispose());this.fabricTarget.dispose();this.target.dispose();}
}
