export type ChapterId = 'intro' | 'self' | 'individuality' | 'relationship' | 'ecosystem';
export interface GeometryEdge {actor:string;edge:'minX'|'maxX'|'minZ'|'maxZ'}
export interface Chapter {
  id:ChapterId;
  number:string;
  name:string;
  introduction:string;
  prompt?:string;
  artwork:string;
  artist:string;
  principle:string;
  location:string;
  space:string;
  arrangement:string;
  atmosphere?:string;
  experience:string;
  zone:{floors:string[];envelope?:string;minX?:GeometryEdge;minZ?:GeometryEdge;maxZ?:GeometryEdge;approach?:{floor:string;level:string;depth:number};forecourt?:{floor:string;edgeSurface:string;reach:number}};
}

/** Curatorial copy and geometry references live together; no guessed room coordinates. */
export const chapters:readonly Chapter[] = [
  {
    id:'intro',number:'00',name:'Intro',introduction:'Welcome to OtherWorld.',
    artwork:'OtherWorld — An immersive tale',artist:'Self · Individuality · Relationship · Ecosystem',
    principle:'Orientation, Atmospheric Transition & Guided Attention',location:'Entrance — Introductory gallery',
    space:'The entrance functions as a transitional threshold between everyday reality and the immersive world of the exhibition, preparing visitors for the narrative journey ahead.',
    arrangement:"Layered fabric banners frame the visitor's path, creating spatial depth and encouraging the gradual discovery of the exhibition's themes.",
    atmosphere:'Reduced ambient lighting creates a sense of separation from the outside world, while selective spotlights establish a visual hierarchy and guide attention toward key narrative messages. The interplay of light and shadow evokes mystery, intimacy, and anticipation.',
    experience:'Encourage visitors to slow down, become more attentive to their surroundings, and emotionally transition into the immersive world of OtherWorld.',
    // Intro and Self share the lower slab, separated by the real curtain doorway.
    zone:{floors:['Lower atrium floor'],envelope:'Main gallery ceiling',minZ:{actor:'Turntable entrance curtain - Left panel',edge:'maxZ'}},
  },
  {
    id:'self',number:'01',name:'Self',introduction:'Everything begins from a centre.',
    prompt:'Click one of tree rings',
    artwork:'Years',artist:'Bartholomäus Traubeck',principle:'Centrality & Contemplation',
    location:'First Floor — Central Atrium',
    space:'Positioned at the architectural centre, the installation establishes the self as the starting point of the exhibition. The centrality of the atrium reflects the concentric growth of tree rings, creating a conceptual connection between architecture, time, and individual existence.',
    arrangement:'The centrally positioned turntable establishes a primary visual and auditory focal point, while the surrounding tree rings represent individual histories shaped by time. The circulation around the installation spatially echoes the outward growth of a tree.',
    atmosphere:'Warm, localized spotlights emphasize the unique textures and growth patterns of each tree ring. The contrast between illuminated objects and subdued surroundings creates an intimate atmosphere that encourages focused observation and contemplation.',
    experience:'Encourage visitors to slow down, turn their attention inward, and reflect on their own existence as something continuously shaped by time and experience.',
    // The lower source slab extends far beyond the occupied building. Constrain
    // it by the actual main ceiling envelope; include the descending ramp.
    zone:{floors:['Lower atrium floor','Continuous descending atrium ramp'],envelope:'Main gallery ceiling',maxZ:{actor:'Turntable entrance curtain - Left panel',edge:'maxZ'}},
  },
  {
    id:'individuality',number:'02',name:'Individuality',introduction:'Every existence grows differently.',
    prompt:'Touch and hold one of the plants',
    artwork:'Interactive Plant Growing',artist:'Christa Sommerer & Laurent Mignonneau',
    principle:'Differentiation & Discovery',location:'Second Floor',
    space:'Moving away from the architectural centre, the second-floor installation introduces a distributed spatial composition. This transition from a single focal point to multiple points of interaction reflects the emergence of individual differences and identities.',
    arrangement:'While the first artwork encourages visitors to focus on a single central existence, the second artwork provides an experience of diversity through multiple independent plants.\nIn the rendering, several plants are positioned on individual pedestals, allowing visitors to choose which plant they want to approach and interact with.',
    atmosphere:'Selective lighting distinguishes the individual plants from their surroundings, emphasizing their unique forms and characteristics. Reduced ambient lighting minimizes visual distractions and directs attention toward the physical plants and their digital expressions.',
    experience:'Encourage independent exploration, personal agency, and an appreciation of diversity by allowing each visitor to construct their own experience through individual choices.',
    // This installation occupies the east side of the shared upper-floor mesh.
    // Its limits come from the atrium edge and the raised gallery threshold.
    zone:{floors:['Upper gallery floor'],minX:{actor:'Continuous descending atrium ramp',edge:'maxX'},minZ:{actor:'Right raised gallery floor2',edge:'maxZ'},approach:{floor:'Continuous descending atrium ramp',level:'Upper gallery floor',depth:.35}},
  },
  {
    id:'relationship',number:'03',name:'Relationship',introduction:'No existence stands alone.',
    artwork:'We are entanglement',artist:'Haru Ji',principle:'Interconnection & Shared Experience',
    location:'Intermediate Level — 2.5 Floor',
    space:'Positioned on an intermediate level, the installation acts as a spatial and conceptual transition between individuality and collective existence. Its shared viewing environment encourages visitors to become aware of other participants, transforming individual interaction into an experience of interconnectedness.\nThis spatial design rationale could be further strengthened by developing an interactive system in which the actions of multiple visitors influence a shared digital environment.',
    arrangement:'The expansive digital imagery and open viewing area establish a shared visual environment. Rather than separating visitors into independent interaction zones, the spatial composition brings them together within a common experience, encouraging awareness of other participants and their surroundings.',
    atmosphere:'Reduced ambient lighting allows the surrounding digital imagery to become the dominant visual and atmospheric element. Cool forest tones and luminous interconnected patterns soften the perception of architectural boundaries, creating a sense of immersion within a shared living network.',
    experience:'Encourage visitors to move beyond individual awareness and recognize the interconnected relationships between themselves, other living entities, and their surrounding environment.',
    zone:{floors:['Right blue room raised floor','Right raised gallery floor2','Shallow curved step 2','Shallow curved step 3','Shallow curved step 4','Shallow curved step 5','Shallow curved step 6'],forecourt:{floor:'Upper gallery floor',edgeSurface:'Shallow curved step 2',reach:3.5}},
  },
  {
    id:'ecosystem',number:'04',name:'Ecosystem',introduction:'We are part of something greater.',
    artwork:'The mediated motion',artist:'Olafur Eliasson',principle:'Environmental Immersion & Integration',
    location:'Second Floor — Peripheral Area',
    space:'Located toward the architectural periphery, the final installation completes the spatial expansion of the exhibition from the centre toward the surrounding environment. This outward progression reflects the narrative transition from individual existence to participation within a larger ecosystem.',
    arrangement:'The installation transforms the entire space into an experiential environment rather than presenting nature as an isolated object. A defined wooden pathway guides visitors through the surrounding natural elements, making movement an essential part of the experience.',
    atmosphere:'Subdued lighting reduces the visual prominence of the architecture and emphasizes the water surface, vegetation, and reflections. The contrast between the defined pathway and the surrounding organic landscape reinforces the relationship between human movement and the natural environment.',
    experience:'Encourage visitors to experience themselves not as separate observers of nature, but as participants moving within a larger interconnected ecological system.',
    zone:{floors:['Left blue room floor','Water gallery - straight timber boardwalk','Water gallery - entry and exit thresholds']},
  },
];

export const chapterTiming={enterDwellMs:350,exitDwellMs:1200,sampleMs:100,introductionMs:8000};
