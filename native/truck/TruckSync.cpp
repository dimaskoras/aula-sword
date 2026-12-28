// SCS Telemetry SDK 1.17. Only publish scalar telemetry on loopback.
#include <winsock2.h>
#include <windows.h>
#include "scssdk_telemetry.h"
#include "eurotrucks2/scssdk_telemetry_eut2.h"
#include "eurotrucks2/scssdk_eut2.h"
#include "amtrucks/scssdk_ats.h"

struct Channel { const char *name; scs_value_type_t type; };
static const Channel channels[] = {
  {SCS_TELEMETRY_TRUCK_CHANNEL_light_lblinker, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_light_rblinker, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_light_parking, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_light_low_beam, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_light_high_beam, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_light_beacon, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_light_brake, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_light_reverse, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_parking_brake, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_wipers, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_engine_enabled, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_fuel_warning, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_brake_air_pressure_warning, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_water_temperature_warning, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_hazard_warning, SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_TRUCK_CHANNEL_speed, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_navigation_speed_limit, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_engine_rpm, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_fuel, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_brake_air_pressure, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_water_temperature, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_wear_engine, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_wear_cabin, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_wear_chassis, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_wear_transmission, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_wear_wheels, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_cruise_control, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_input_steering, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_input_throttle, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRUCK_CHANNEL_input_brake, SCS_VALUE_TYPE_float},
  {SCS_TELEMETRY_TRAILER_CHANNEL_connected,SCS_VALUE_TYPE_bool},
  {SCS_TELEMETRY_CHANNEL_game_time,SCS_VALUE_TYPE_u32}
};
struct Frame {
  char tag[4];
  float values[_countof(channels)], capacity, rpmLimit, paused, fine, delivery;
};
static_assert(sizeof(Frame)==152);
static Frame frame{};
static SOCKET output=INVALID_SOCKET;
static sockaddr_in target{};
static ULONGLONG nextFrame=0;

static void publish(){
  if(output==INVALID_SOCKET)return;
  sendto(output,reinterpret_cast<const char*>(&frame),sizeof(frame),0,
         reinterpret_cast<const sockaddr*>(&target),sizeof(target));
}
static SCSAPI_VOID update(scs_string_t,scs_u32_t,const scs_value_t* v,scs_context_t ctx){
  float& n=*static_cast<float*>(ctx);
  if(!v){n=0;return;}
  if(v->type==SCS_VALUE_TYPE_bool)n=v->value_bool.value?1.f:0.f;
  if(v->type==SCS_VALUE_TYPE_float)n=v->value_float.value;
  if(v->type==SCS_VALUE_TYPE_u32)n=float(v->value_u32.value%1440);
}
static SCSAPI_VOID event(scs_event_t id,const void* info,scs_context_t){
  if(id==SCS_TELEMETRY_EVENT_configuration){
    auto c=static_cast<const scs_telemetry_configuration_t*>(info);
    if(!c||strcmp(c->id,SCS_TELEMETRY_CONFIG_truck))return;
    frame.capacity=frame.rpmLimit=0;
    for(auto a=c->attributes;a&&a->name;++a){
      if(a->value.type!=SCS_VALUE_TYPE_float)continue;
      if(!strcmp(a->name,SCS_TELEMETRY_CONFIG_ATTRIBUTE_fuel_capacity))frame.capacity=a->value.value_float.value;
      if(!strcmp(a->name,SCS_TELEMETRY_CONFIG_ATTRIBUTE_rpm_limit))frame.rpmLimit=a->value.value_float.value;
    }
    return;
  }
  if(id==SCS_TELEMETRY_EVENT_gameplay){
    auto g=static_cast<const scs_telemetry_gameplay_event_t*>(info);
    if(g&&!strcmp(g->id,SCS_TELEMETRY_GAMEPLAY_EVENT_player_fined))++frame.fine;
    if(g&&!strcmp(g->id,SCS_TELEMETRY_GAMEPLAY_EVENT_job_delivered))++frame.delivery;
    return;
  }
  if(id==SCS_TELEMETRY_EVENT_paused){frame.paused=1;publish();return;}
  if(id==SCS_TELEMETRY_EVENT_started){frame.paused=0;nextFrame=0;return;}
  auto now=GetTickCount64();
  if(now<nextFrame)return;
  nextFrame=now+(frame.paused?400:45);
  publish();
}
SCSAPI_VOID scs_telemetry_shutdown(void){
  if(output==INVALID_SOCKET)return;
  frame.paused=-1;publish();
  closesocket(output);output=INVALID_SOCKET;WSACleanup();
}
SCSAPI_RESULT scs_telemetry_init(scs_u32_t version,const scs_telemetry_init_params_t* params){
  if(version!=SCS_TELEMETRY_VERSION_1_01)return SCS_RESULT_unsupported;
  auto p=static_cast<const scs_telemetry_init_params_v101_t*>(params);
  if(strcmp(p->common.game_id,SCS_GAME_ID_EUT2)&&strcmp(p->common.game_id,SCS_GAME_ID_ATS))return SCS_RESULT_unsupported;
  frame=Frame{{'S','T','1',strcmp(p->common.game_id,SCS_GAME_ID_EUT2)?'A':'E'}};
  frame.paused=1;
  WSADATA data{};
  if(WSAStartup(MAKEWORD(2,2),&data))return SCS_RESULT_generic_error;
  output=socket(AF_INET,SOCK_DGRAM,IPPROTO_UDP);
  if(output==INVALID_SOCKET){WSACleanup();return SCS_RESULT_generic_error;}
  u_long mode=1;
  target.sin_family=AF_INET;
  target.sin_addr.s_addr=htonl(INADDR_LOOPBACK);
  target.sin_port=htons(38475);
  bool ok=!ioctlsocket(output,FIONBIO,&mode);
  const scs_event_t events[]={SCS_TELEMETRY_EVENT_started,SCS_TELEMETRY_EVENT_paused,
    SCS_TELEMETRY_EVENT_frame_end,SCS_TELEMETRY_EVENT_configuration,SCS_TELEMETRY_EVENT_gameplay};
  for(auto id:events)ok=ok&&p->register_for_event(id,event,nullptr)==SCS_RESULT_ok;
  for(unsigned i=0;ok&&i<_countof(channels);++i){
    auto result=p->register_for_channel(channels[i].name,SCS_U32_NIL,channels[i].type,
      SCS_TELEMETRY_CHANNEL_FLAG_none,update,&frame.values[i]);
    if(i<2&&result!=SCS_RESULT_ok)ok=false;
  }
  if(!ok){scs_telemetry_shutdown();return SCS_RESULT_generic_error;}
  p->common.log(SCS_LOG_TYPE_message,"Swordry Truck Sync started");
  return SCS_RESULT_ok;
}
