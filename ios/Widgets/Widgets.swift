import SwiftUI
import WidgetKit

enum Look {
    static let tint = Color(red: 0.95, green: 0.72, blue: 0.5)
    static let background = Color(red: 0.114, green: 0.114, blue: 0.106)
}

@main
struct Widgets: WidgetBundle {
    var body: some Widget {
        TimerWidget()
        PeeControl()
        PoopControl()
        MealControl()
        WalkControl()
    }
}
