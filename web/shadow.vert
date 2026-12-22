#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 paint;
void main(){
    if(int(paint.y)==8){gl_Position=vec4(2.,2.,2.,1.);return;}
    gl_Position=vec4((position.xz-position.y*vec2(.64,-.32)/.81)/2930.,-position.y/1100.,1.);
}
