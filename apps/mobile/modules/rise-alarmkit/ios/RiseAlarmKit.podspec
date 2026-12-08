Pod::Spec.new do |s|
  s.name           = 'RiseAlarmKit'
  s.version        = '1.0.0'
  s.summary        = 'Rise: schedule real system alarms with iOS AlarmKit'
  s.description    = 'A minimal bridge to AlarmKit (iOS 26+): authorization, schedule, cancel and list one-off alarms.'
  s.license        = 'MIT'
  s.author         = 'Rise'
  s.homepage       = 'https://github.com/rawi04/WakeMeUp'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: 'https://github.com/rawi04/WakeMeUp.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # AlarmKit only exists on iOS 26+; weak-link so the app still launches on older iOS.
  s.weak_frameworks = 'AlarmKit'

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
