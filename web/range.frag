#version 300 es
precision highp float;
in vec3 where;
in vec3 base;
in float detail;
flat in int surface;
uniform mat4 eye;
uniform mat4 plane;
uniform highp sampler2DShadow canopy;
uniform float time;
out vec4 colour;
float noiseAt(vec2 xy){
    vec3 p=fract(vec3(xy.xyx)*.1031);
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
}
void main(){
    vec3 n=normalize(cross(dFdx(where),dFdy(where)));
    vec3 light=normalize(vec3(.64,.81,-.32));
    vec3 toEye=eye[3].xyz-where;
    vec3 v=normalize(toEye);
    float distance=length(toEye);
    float sun=max(dot(n,light),0.);
    float sky=n.y*.5+.5;
    float rim=1.-clamp(dot(n,v),0.,1.);
    vec3 diffuse=vec3(.40,.51,.63)+sky*vec3(.26,.26,.23)+vec3(.54,.42,.25)*sun;
    vec3 rgb=base*diffuse;
    if(surface==1){
        float depth=smoothstep(.0,26.,detail);
        rgb=mix(vec3(.43,.88,.79), vec3(.064,.55,.646),depth);
        rgb=mix(rgb,vec3(.67,.87,.91),.49*pow(1.-clamp(v.y,0.,1.),5.));
        vec2 uv=where.xz*vec2(.07,.46);
        float glint=noiseAt(floor(uv+vec2(time*.31,0.)));
        rgb+=.29*step(.91,glint)*max(0.,sin(time*2.7+glint*62.83+floor(uv.y)));
        rgb+=.16*(1.-smoothstep(.0,2.1,abs(detail-2.+sin(time+where.x*.2))));
    }else if(surface==2){
        rgb=mix(rgb,vec3(.53,.69,.79),.16+.1*detail);
    }else if(surface==3){
        rgb=base*(vec3(.45,.48,.54)+vec3(.20,.20,.16)*sky+vec3(.61,.55,.46)*sun);
        rgb+=vec3(1.,.9,.65)*pow(max(dot(n,normalize(light+v)),0.),22.)*.28;
    }else if(surface==4){
        rgb=base*1.22;
    }else if(surface==5){
        vec3 reflection=reflect(-v,n);
        rgb=mix(vec3(.04,.16,.24),vec3(.31,.77,.84),smoothstep(-.4,.6,reflection.y));
        rgb+=vec3(.48,.54,.52)*rim*rim;
        rgb+=vec3(.88,.9,.77)*pow(max(0.,dot(reflection,light)),35.);
    }
    vec2 samplePoint=(where.xz-where.y*light.xz/light.y)/2930.;
    float blocked=1.-texture(canopy,vec3(samplePoint*.5+.5,.5-(where.y+1.6)/2200.));
    if(surface==0)rgb*=1.-vec3(.43,.34,.25)*blocked;
    vec3 local=where-plane[3].xyz;
    float shade=0.;
    if(local.y<.20 && local.y> -55. && length(local)<88.){
        vec2 shift=local.xz+light.xz*(2.0-local.y)/light.y;
        vec2 right=normalize(plane[0].xz);
        vec2 body=vec2(dot(shift,right),dot(shift,vec2(-right.y,right.x)));
        float nose=length(body*vec2(.73,.25));
        float fans=length(vec2(abs(body.x)-4.38,body.y+.44))*.52;
        float booms=max(abs(body.y+.44)*2.1,abs(body.x)*.225);
        float tail=max(abs(body.y-4.1)*2.0,abs(body.x)*.46);
        float shadow=min(min(nose,fans),min(booms,tail));
        shade=(1.-smoothstep(.88+local.y*.015,1.14-local.y*.018,shadow))*(1.-smoothstep(10.,55.,-local.y));
    }
    rgb*=1.-vec3(.55,.44,.32)*shade;
    float fog=1.-exp(-max(0.,distance-100.)*.000255);
    vec3 haze=mix(vec3(.51,.72,.81),vec3(.93,.85,.73),smoothstep(2300.,9700.,distance));
    if(eye[3].y>2000.){
        if(surface==2)rgb=vec3(.10,.18,.21);
        else rgb=mix(rgb,vec3(.99,.88,.69),.05);
    }else rgb=mix(rgb,haze,fog);
    if(surface==7){
        rgb=mix(base,vec3(1.,.945,.84),.22*sun);
        rgb=mix(rgb,vec3(.69,.82,.86),.33-.14*sky);
    }
    colour=vec4(rgb,1.);
}
