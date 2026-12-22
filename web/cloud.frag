#version 300 es
precision highp float;
in vec2 screen;
uniform mat4 eye;
uniform vec4 lens;
uniform vec4 weather;
out vec4 colour;
float stars(vec3 d){
    vec3 st=d*212.;
    vec3 h=fract(floor(st)*.1031);
    h+=dot(h,h.yzx+33.33);
    float v=fract((h.x+h.y)*h.z);
    float radius=length(fract(st)-.5);
    return step(.988,v)*(1.-smoothstep(.10,.39,radius))*smoothstep(.18,.44,d.y);
}
void main(){
    vec3 dir=normalize(mat3(eye)*vec3(screen*lens.xy,-1.0));
    vec3 sky=mix(vec3(1.,.853,.647),vec3(.38,.754,.852),smoothstep(.0,.36,dir.y));
    sky=mix(sky,vec3(.087,.394,.682),smoothstep(.19,.88,dir.y));
    float sun=length(dir-normalize(vec3(.48,.295,-1.)));
    sky+=vec3(.64,.39,.19)*exp(-sun*4.4);
    sky=mix(sky,vec3(1.,1.,.879),1.-smoothstep(.047,.048,sun));
    if(weather.y>0.){
        sky=mix(vec3(.90,.92,.93),vec3(.34,.51,.65),smoothstep(-.1,.55,dir.y));
        sky+=vec3(.36,.30,.22)*exp(-sun*5.7);
    }
    if(weather.w>0.){
        float night=smoothstep(.34,.91,weather.w);
        vec3 horizon=mix(vec3(1.,.586,.285),vec3(.68,.365,.50),night);
        vec3 band=mix(vec3(.82,.375,.344),vec3(.22,.205,.405),night);
        vec3 upper=mix(vec3(.145,.246,.45),vec3(.027,.066,.175),night);
        sky=mix(horizon,band,smoothstep(.015,.23,dir.y));
        sky=mix(sky,upper,smoothstep(.11,.59,dir.y));
        float last=length(dir-normalize(vec3(.78,.385-.47*weather.w,-.72)));
        sky+=vec3(.75,.49,.21)*exp(-last*4.5)*(1.-night*.57);
        sky=mix(sky,vec3(1.,1.,.755),1.-smoothstep(.068,.070,last));
        sky+=stars(dir)*night;
    }
    if(eye[3].y>2000.)sky=vec3(.10,.18,.21);
    colour=vec4(sky,1.);
}
