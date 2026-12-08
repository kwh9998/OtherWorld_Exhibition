import { ACESFilmicToneMapping, Box3, DirectionalLight, Group, HemisphereLight, Mesh, MeshPhysicalMaterial, Object3D, PerspectiveCamera, Quaternion, Scene, SRGBColorSpace, Vector3, WebGLRenderer } from 'three';

/** A separately lit copy of the selected artwork; gallery transforms stay untouched. */
export class TreePreview {
  readonly element=document.createElement('div');
  private readonly toggle=document.createElement('button');
  private renderer?:WebGLRenderer;
  private readonly scene=new Scene();
  private readonly camera=new PerspectiveCamera(34,1,.01,30);
  private readonly pivot=new Group();
  private materials:MeshPhysicalMaterial[]=[];
  private source?:Object3D;
  private visible=false;
  private paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
  private elapsed=0;
  private highlightTime=0;
  private upright=false;
  constructor(){
    this.element.className='tree-preview';this.element.setAttribute('role','group');this.element.setAttribute('aria-label','Rotating tree-ring preview');
    this.toggle.type='button';this.toggle.className='tree-rotation-toggle';this.syncToggle();
    this.toggle.addEventListener('click',()=>{this.paused=!this.paused;this.syncToggle();});
    this.scene.add(this.pivot,new HemisphereLight('#fff7e6','#85725d',2));
    const key=new DirectionalLight('#fff3df',3.2);key.position.set(-3,4,5);
    const fill=new DirectionalLight('#ffffff',1.3);fill.position.set(4,-1,3);this.scene.add(key,fill);
    this.camera.position.set(0,0,4);this.camera.lookAt(0,0,0);
  }
  private syncToggle(){this.toggle.textContent=this.paused?'Resume rotation':'Pause rotation';this.toggle.setAttribute('aria-pressed',String(!this.paused));}
  show(source:Object3D,eye:Vector3,label:string,upright=false):void {
    this.upright=upright;
    this.element.setAttribute('aria-label',upright?'Rotating plant preview':'Rotating tree-ring preview');
    if(!this.renderer){
      this.renderer=new WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});this.renderer.setClearColor(0,0);
      this.renderer.outputColorSpace=SRGBColorSpace;this.renderer.toneMapping=ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.1;
      this.renderer.domElement.setAttribute('role','img');this.element.append(this.renderer.domElement,this.toggle);
    }
    this.renderer.domElement.setAttribute('aria-label',`${label}, three-dimensional ${upright?'plant':'tree-ring'} preview`);
    if(this.source!==source||upright){
      this.materials.forEach(m=>m.dispose());this.materials=[];this.pivot.clear();this.elapsed=0;this.highlightTime=0;
      source.updateWorldMatrix(true,true);
      const copy=source.clone(true);copy.matrixAutoUpdate=false;copy.matrix.copy(source.matrixWorld);
      copy.traverse(node=>{if(node instanceof Mesh){node.castShadow=false;node.receiveShadow=false;
        const clone=(material:MeshPhysicalMaterial)=>{const m=material.clone();m.onBeforeCompile=material.onBeforeCompile;m.customProgramCacheKey=material.customProgramCacheKey.bind(material);m.emissiveIntensity=0;m.specularIntensity=.18;m.clearcoat=0;m.roughness=Math.max(.85,m.roughness);this.materials.push(m);return m;};
        node.material=Array.isArray(node.material)?node.material.map(clone):clone(node.material);
      }});
      const centered=new Group();centered.add(copy);centered.updateMatrixWorld(true);
      const points:Vector3[]=[];
      copy.traverse(node=>{if(node instanceof Mesh){const p=node.geometry.attributes.position,stride=Math.max(1,Math.floor(p.count/1500));for(let i=0;i<p.count;i+=stride)points.push(new Vector3().fromBufferAttribute(p,i).applyMatrix4(node.matrixWorld));}});
      const center=new Box3().setFromObject(centered).getCenter(new Vector3());
      // The smallest covariance eigenvector follows the thin direction of a slice.
      const mean=points.reduce((s,p)=>s.add(p),new Vector3()).multiplyScalar(1/Math.max(1,points.length));
      const a=[[0,0,0],[0,0,0],[0,0,0]],vectors=[[1,0,0],[0,1,0],[0,0,1]];
      for(const p of points){const v=p.clone().sub(mean).toArray();for(let i=0;i<3;i++)for(let j=0;j<3;j++)a[i][j]+=v[i]*v[j];}
      for(let iteration=0;iteration<24;iteration++){
        let p=0,q=1;for(const [i,j] of [[0,2],[1,2]])if(Math.abs(a[i][j])>Math.abs(a[p][q])){p=i;q=j;}
        if(Math.abs(a[p][q])<1e-10)break;
        const angle=.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]),c=Math.cos(angle),s=Math.sin(angle);
        const app=a[p][p],aqq=a[q][q],apq=a[p][q];
        a[p][p]=c*c*app-2*s*c*apq+s*s*aqq;a[q][q]=s*s*app+2*s*c*apq+c*c*aqq;a[p][q]=a[q][p]=0;
        for(let k=0;k<3;k++){if(k!==p&&k!==q){const x=a[k][p],y=a[k][q];a[k][p]=a[p][k]=c*x-s*y;a[k][q]=a[q][k]=s*x+c*y;}const x=vectors[k][p],y=vectors[k][q];vectors[k][p]=c*x-s*y;vectors[k][q]=s*x+c*y;}
      }
      const index=[0,1,2].sort((i,j)=>a[i][i]-a[j][j])[0];
      const normal=new Vector3(vectors[0][index],vectors[1][index],vectors[2][index]).normalize();if(normal.dot(eye.clone().sub(center))<0)normal.negate();
      const pose=new Group();centered.position.copy(center).negate();pose.add(centered);if(!upright)pose.quaternion.copy(new Quaternion().setFromUnitVectors(normal,new Vector3(0,0,1)));pose.updateMatrixWorld(true);
      const box=new Box3().setFromObject(pose),size=box.getSize(new Vector3());pose.scale.setScalar(2.05/Math.max(size.x,size.y));this.pivot.add(pose);this.pivot.rotation.set(0,0,0);
      this.source=source;
    }
    this.visible=true;
  }
  highlight():void{this.highlightTime=5;}
  update(dt:number,motionPaused:boolean):void {
    if(!this.visible||!this.renderer||document.hidden)return;
    if(!this.paused&&!motionPaused)this.elapsed+=dt;
    if(this.upright)this.pivot.rotation.set(0,this.elapsed*.09,0);
    else this.pivot.rotation.set(.06,Math.sin(this.elapsed*.15)*.22,this.elapsed*.045);
    this.highlightTime=Math.max(0,this.highlightTime-dt);
    for(const m of this.materials){m.emissive.setRGB(.55,.25,.04);m.emissiveMap=m.map;m.emissiveIntensity=this.highlightTime>0?.2+.1*Math.sin(this.highlightTime*3):0;}
    const width=Math.round(this.element.clientWidth),height=Math.round(this.element.clientHeight);if(!width||!height)return;
    const ratio=Math.min(devicePixelRatio,1.5);this.renderer.setPixelRatio(ratio);
    const canvas=this.renderer.domElement;if(canvas.width!==Math.round(width*ratio)||canvas.height!==Math.round(height*ratio))this.renderer.setSize(width,height,false);
    this.camera.aspect=width/height;this.camera.position.z=1.12/Math.tan(34*Math.PI/360)*Math.max(1,1/this.camera.aspect);this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene,this.camera);this.element.dataset.rotation=String(this.elapsed*.045);
  }
  hide():void{this.visible=false;}
  dispose():void{this.hide();this.materials.forEach(m=>m.dispose());this.renderer?.dispose();this.renderer?.forceContextLoss();this.element.remove();}
}
