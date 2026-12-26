import UIKit

/// Sayfa üst üste kapandığında görünen ekran: oyunun renklerinde başlık, açıklama ve bir düğme.
final class Notice: UIView {
    init(retry: @escaping () -> Void) {
        super.init(frame: .zero)
        backgroundColor = UIColor(named: "Emaye")
        let sun = UIColor(red: 1, green: 0.776, blue: 0.161, alpha: 1), lime = UIColor(red: 0.984, green: 0.969, blue: 0.933, alpha: 1), night = UIColor(red: 0.078, green: 0.125, blue: 0.169, alpha: 1)
        let button = UIButton(type: .system, primaryAction: UIAction(title: NSLocalizedString("retry", comment: "")) { _ in retry() })
        button.titleLabel?.font = .systemFont(ofSize: 18, weight: .bold)
        button.tintColor = night
        button.backgroundColor = sun
        button.layer.cornerRadius = 4
        let column = UIStackView(arrangedSubviews: [Self.label("crashed_title", 28, .bold, sun), Self.label("crashed_text", 18, .medium, lime), button])
        column.axis = .vertical
        column.alignment = .center
        column.spacing = 14
        column.translatesAutoresizingMaskIntoConstraints = false
        addSubview(column)
        NSLayoutConstraint.activate([
            column.centerXAnchor.constraint(equalTo: centerXAnchor), column.centerYAnchor.constraint(equalTo: centerYAnchor),
            column.widthAnchor.constraint(lessThanOrEqualToConstant: 560), column.widthAnchor.constraint(lessThanOrEqualTo: safeAreaLayoutGuide.widthAnchor, constant: -48),
            button.heightAnchor.constraint(equalToConstant: 52), button.widthAnchor.constraint(greaterThanOrEqualToConstant: 160),
        ])
    }

    required init?(coder: NSCoder) { fatalError("ekran koddan kurulur") }

    private static func label(_ key: String, _ size: CGFloat, _ weight: UIFont.Weight, _ color: UIColor) -> UILabel {
        let label = UILabel()
        label.text = NSLocalizedString(key, comment: "")
        label.font = .systemFont(ofSize: size, weight: weight)
        label.textColor = color
        label.numberOfLines = 0
        label.textAlignment = .center
        return label
    }
}
