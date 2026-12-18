import { fetchAsset } from '../assets/urls';
import { CubeCamera, HalfFloatType, LightProbe, PerspectiveCamera, Scene, SphericalHarmonics3, Vector3, WebGLCubeRenderTarget, WebGLRenderer } from 'three';
import { LightProbeGenerator } from 'three/addons/lights/LightProbeGenerator.js';

/** One-bounce, low-frequency diffuse room radiance; not a Lumen replacement. */
export class RoomIrradiance {
  readonly light=new LightProbe(undefined,0);
  private readonly samples: {name:string;position:Vector3;sh:SphericalHarmonics3}[]=[];
  private readonly eye=new Vector3(Infinity,Infinity,Infinity);
  private readonly strength=.8;
  private readonly atriumStrength=1;
  private readonly entranceStrength=.85;
  private readonly warmth=new Vector3(1,1,1);
  private capturing=false;
  private readonly exportDiagnostics=import.meta.env.DEV&&new URLSearchParams(location.search).has('bakeIrradiance');
  private readonly definitions=[
    {name:'Turntable',position:[-3.4,-2.15,-2.8]},
    {name:'Atrium',position:[-7,1.5,-4]},
    {name:'Entrance',position:[-2.3,-2.15,7]},
    {name:'Water gallery',position:[-23,1.5,-3.6]},
    {name:'Individuality',position:[4.2,1.5,1.8]},{name:'Relationship',position:[3,1.5,-6.5]},
  ];

  constructor(scene:Scene){this.light.name='Room surface irradiance - one bounce';scene.add(this.light);}

  async load():Promise<void>{
    const response=await fetchAsset('/models/local-updates/irradiance.json');
    if(!response.ok)throw new Error(`Room irradiance returned ${response.status}`);
    const data=await response.json() as {version:number;samples:{name:string;position:number[];sh:number[]}[]};
    if(data.version!==1||data.samples.length!==this.definitions.length)throw new Error('Invalid room irradiance manifest.');
    for(const s of data.samples){
      if(s.sh.length!==27||!s.sh.every(Number.isFinite))throw new Error('Invalid irradiance coefficients.');
      this.samples.push({name:s.name,position:new Vector3().fromArray(s.position),sh:new SphericalHarmonics3().fromArray(s.sh)});
    }
    this.light.intensity=this.strength;
  }

  async capture(renderer:WebGLRenderer,scene:Scene,selectLights:(camera:PerspectiveCamera)=>void):Promise<void>{
    const target=new WebGLCubeRenderTarget(32,{type:HalfFloatType,generateMipmaps:false});
    const cube=new CubeCamera(.06,100,target);
    const selector=new PerspectiveCamera();
    // Keep this probe disabled throughout capture: never feed GI back into itself.
    this.light.intensity=0;
    this.capturing=true;
    try{
      for(const definition of this.definitions){
        cube.position.fromArray(definition.position);selector.position.copy(cube.position);
        selector.lookAt(cube.position.clone().add(new Vector3(0,0,-1)));selector.updateMatrixWorld();
        selectLights(selector);cube.update(renderer,scene);
        const captured=await LightProbeGenerator.fromCubeRenderTarget(renderer,target);
        if(!captured.sh.coefficients.every(c=>[c.x,c.y,c.z].every(Number.isFinite)))throw new Error('Room irradiance capture contains invalid values.');
        this.samples.push({name:definition.name,position:cube.position.clone(),sh:captured.sh.clone()});
      }
    }finally{target.dispose();this.capturing=false;}
    this.light.intensity=this.strength;
  }

  update(position:Vector3):void{
    if(this.capturing)return;
    if(this.eye.distanceToSquared(position)<.1*.1)return;
    this.eye.copy(position);this.light.sh.zero();
    // Prefer the same floor and nearest room; blend without abrupt color changes.
    const weights=this.samples.map(s=>1/Math.pow(Math.max(.75,Math.hypot(position.x-s.position.x,(position.y-s.position.y)*4,position.z-s.position.z)),4));
    const sum=weights.reduce((a,b)=>a+b,0);
    const atriumWeight=this.samples.reduce((total,s,i)=>total+(s.name==='Atrium'?weights[i]/sum:0),0);
    const entranceWeight=this.samples.reduce((total,s,i)=>total+(s.name==='Entrance'?weights[i]/sum:0),0);
    this.light.intensity=this.strength+(this.atriumStrength-this.strength)*atriumWeight+(this.entranceStrength-this.strength)*entranceWeight;
    this.samples.forEach((s,i)=>this.light.sh.addScaledSH(s.sh,weights[i]/sum));
    this.light.sh.coefficients.forEach(c=>c.multiply(this.warmth));
  }
  get statistics(){return{method:'one-bounce room-surface diffuse probes',count:this.samples.length,strength:this.light.intensity,baseStrength:this.strength,atriumStrength:this.atriumStrength,entranceStrength:this.entranceStrength,warmth:this.warmth.toArray(),...(this.exportDiagnostics?{coefficients:this.samples.map(s=>({name:s.name,position:s.position.toArray(),sh:s.sh.toArray()}))}:{})};}
  dispose():void{this.light.removeFromParent();}
}
