#version 300 es
precision highp float;
in vec2 screen;
uniform mat4 eye;
uniform vec4 lens;
out vec4 colour;
void main(){
    vec3 dir=normalize(mat3(eye)*vec3(screen*lens.xy,-1.0));
    vec3 sky=mix(vec3(1.,.853,.647),vec3(.38,.754,.852),smoothstep(.0,.36,dir.y));
    sky=mix(sky,vec3(.087,.394,.682),smoothstep(.19,.88,dir.y));
    float sun=length(dir-normalize(vec3(.48,.295,-1.)));
    sky+=vec3(.64,.39,.19)*exp(-sun*4.4);
    sky=mix(sky,vec3(1.,1.,.879),1.-smoothstep(.047,.048,sun));
    if(eye[3].y>2000.)sky=vec3(.10,.18,.21);
    colour=vec4(sky,1.);
}
